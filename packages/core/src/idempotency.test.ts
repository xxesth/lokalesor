// Tekrar güvenliği (ADR-038), gerçek Postgres. Soru sorma üzerinden: tekrar → tek soru, tek atama, tek yayın.
import type { AskQuestionInput } from "@lokale/contracts";
import { assignments, idempotencyKeys, questions } from "@lokale/db";
import { DEMO_CONFIG } from "@lokale/domain";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { idempotent, purgeIdempotencyKeys, requestHash, type IdempotencyRequest } from "./idempotency";
import { askQuestion } from "./questions";
import { T0, createTestCore, dbAvailable, insertUser, resetDb, truncateAll, type TestCore } from "./test/harness";

describe("requestHash", () => {
  it("alan sırası önemsiz, içerik önemli", () => {
    expect(requestHash("post", "/api/x", { a: 1, b: [2, { c: 3, d: 4 }] })).toBe(requestHash("POST", "/api/x", { b: [2, { d: 4, c: 3 }], a: 1 }));
    expect(requestHash("POST", "/api/x", { a: 1 })).not.toBe(requestHash("POST", "/api/x", { a: 2 }));
    expect(requestHash("POST", "/api/x", { a: 1 })).not.toBe(requestHash("POST", "/api/y", { a: 1 }));
  });
});

const ok = await dbAvailable();

describe.skipIf(!ok)("idempotent (gerçek Postgres)", () => {
  let t: TestCore;
  const input: AskQuestionInput = { city: "istanbul", district: "kadikoy", text: "Kadıköy'de uygun akşam yemeği?", topic: "local_food", budget: "low" };
  const req = (key: string, body: unknown = input): IdempotencyRequest => ({ userId: "efe", key, method: "POST", path: "/api/questions", body });
  const ask = (key: string | null, body: AskQuestionInput = input) =>
    idempotent(t.ctx, key ? req(key, body) : null, () => askQuestion(t.ctx, "efe", body));
  const count = async (table: typeof questions | typeof assignments | typeof idempotencyKeys) =>
    (await t.handle.db.select({ n: sql<number>`count(*)::int` }).from(table))[0]!.n;

  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
  });
  afterAll(async () => t?.close());
  beforeEach(async () => {
    await truncateAll(t);
    t.clock.set({ now: T0, cfg: DEMO_CONFIG });
    await insertUser(t, { id: "efe", city: "ankara" });
    await insertUser(t, { id: "mert", district: "kadikoy", interests: ["local_food"] });
    await insertUser(t, { id: "nevin", district: "moda", interests: ["local_food"] });
  });

  it("aynı anahtarla tekrar: işlem bir kez yapılır, aynı sonuç döner, yayın ve süre işi tekrar gitmez", async () => {
    const first = await ask("anahtar-0001");
    const publishedAfterFirst = t.published.length;
    const second = await ask("anahtar-0001");
    expect(first.replayed).toBe(false);
    expect(second).toEqual({ result: first.result, replayed: true });
    expect(await count(questions)).toBe(1);
    expect(await count(assignments)).toBe(1);
    expect(t.published.length).toBe(publishedAfterFirst);
    expect(t.scheduled).toHaveLength(1);
  });

  it("anahtarsız istek her seferinde yeniden işlenir", async () => {
    await ask(null);
    await ask(null);
    expect(await count(questions)).toBe(2);
  });

  it("aynı anahtar farklı gövdeyle: IDEMPOTENCY_KEY_REUSED, ikinci işlem yapılmaz", async () => {
    await ask("anahtar-0002");
    await expect(ask("anahtar-0002", { ...input, text: "Bambaşka bir soru, Moda'da kahve?" })).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    expect(await count(questions)).toBe(1);
  });

  it("aynı anahtarla eşzamanlı 8 istek: tek soru, hepsi aynı sonucu alır", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => ask("anahtar-0003")));
    expect(await count(questions)).toBe(1);
    // jsonb anahtar sırasını değiştirir: içerik karşılaştırılır, metin değil
    for (const r of results) expect(r.result).toEqual(results[0]!.result);
    expect(results.filter((r) => !r.replayed)).toHaveLength(1);
  });

  it("iş hata verirse anahtar da geri alınır; aynı anahtarla tekrar deneme işi yapar", async () => {
    await expect(idempotent(t.ctx, req("anahtar-0004"), async () => {
      await askQuestion(t.ctx, "efe", input);
      throw new Error("ağ koptu");
    })).rejects.toThrow("ağ koptu");
    expect(await count(questions)).toBe(0); // soru da geri alındı (aynı transaction)
    expect(await count(idempotencyKeys)).toBe(0);
    const retry = await ask("anahtar-0004");
    expect(retry.replayed).toBe(false);
    expect(await count(questions)).toBe(1);
  });

  it("anahtarlar kullanıcıya özeldir", async () => {
    await insertUser(t, { id: "ali", city: "ankara" });
    await ask("ortak-anahtar");
    const other = await idempotent(t.ctx, { ...req("ortak-anahtar"), userId: "ali" }, () => askQuestion(t.ctx, "ali", input));
    expect(other.replayed).toBe(false);
    expect(await count(questions)).toBe(2);
  });

  it("24 saatten eski anahtarlar silinir", async () => {
    await ask("anahtar-0005");
    t.clock.set({ now: T0 + 25 * 60 * 60_000 });
    expect(await purgeIdempotencyKeys(t.ctx)).toBe(1);
    expect(await count(idempotencyKeys)).toBe(0);
  });
});
