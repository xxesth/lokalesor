// Redis kesintisi (ADR-037): commit edilmiş istek Redis'i beklemez, hata loglanır, veri yazılmış olur.
import { assignments, questions } from "@lokale/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assignNext } from "./assignments";
import { createCore, withTimeout, type Core } from "./create-core";
import { newId } from "./ids";
import { TEST_DB_URL, createTestCore, dbAvailable, insertUser, resetDb, type TestCore } from "./test/harness";
import { withTx } from "./tx";

describe("withTimeout", () => {
  it("süresinde biten sözü geçirir, bitmeyeni reddeder", async () => {
    await expect(withTimeout(Promise.resolve(1), 50, "x")).resolves.toBe(1);
    await expect(withTimeout(new Promise(() => {}), 20, "yayın")).rejects.toThrow("yayın: 20 ms");
  });
});

const ok = await dbAvailable();

describe.skipIf(!ok)("createCore, Redis kullanılamazken (gerçek Postgres)", () => {
  let t: TestCore;
  const cores: Core[] = [];
  const errors: string[] = [];
  const log = { info() {}, warn() {}, error: (_o: object, m?: string) => void errors.push(m ?? "") };

  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
    await insertUser(t, { id: "efe", city: "ankara" });
    await insertUser(t, { id: "mert", district: "kadikoy", interests: ["local_food"] });
  });
  afterAll(async () => {
    for (const c of cores) await c.close();
    await t?.close();
  });

  async function askWith(core: Core) {
    const id = newId();
    const started = Date.now();
    await withTx(core.ctx, async (tx) => {
      await tx.db.insert(questions).values({ id, touristId: "efe", city: "istanbul", district: "kadikoy", text: "Kesinti testi sorusu?", topic: "local_food", budget: "low" });
      await assignNext(tx, id, null);
    });
    return { id, ms: Date.now() - started };
  }

  it("Redis'e ulaşılamıyorsa istek beklemeden biter, atama yazılır, hata loglanır", async () => {
    // 1. port: bağlantı reddedilir
    const core = createCore({ databaseUrl: TEST_DB_URL, redisUrl: "redis://127.0.0.1:1", devOverrides: false, log });
    cores.push(core);
    const { id, ms } = await askWith(core);
    expect(ms).toBeLessThan(500);
    expect(await t.handle.db.select().from(assignments).where(eq(assignments.questionId, id))).toHaveLength(1);
    expect(errors.some((e) => e.includes("süre işi"))).toBe(true);
    expect(errors.some((e) => e.includes("realtime yayını"))).toBe(true);
  });

  it("REDIS_URL yoksa yan etkiler atlanır, redis null", async () => {
    const core = createCore({ databaseUrl: TEST_DB_URL, devOverrides: false, log });
    cores.push(core);
    expect(core.redis).toBeNull();
    const { id } = await askWith(core);
    expect(await t.handle.db.select().from(assignments).where(eq(assignments.questionId, id))).toHaveLength(1);
  });
});
