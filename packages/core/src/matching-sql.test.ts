// Eşleştirmenin SQL tarafı (yük testi iyileştirmesi), gerçek Postgres:
// - SQL ön sıralaması domain.rankCandidates ile aynı sırayı vermeli (kural tek yerde, SQL sadece hızlandırır)
// - en iyi sayfadaki adayların hepsi kilitliyse sonraki sayfaya geçilmeli (yanlışlıkla açık havuza düşmemeli)
// - local_stats yenilemesi başka bir kopya yenilerken turu atlamalı
import type { Question, Topic } from "@lokale/contracts";
import { assignments, questions, users } from "@lokale/db";
import { DEMO_CONFIG, rankCandidates } from "@lokale/domain";
import { inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CANDIDATE_PAGE, assignNext, loadCandidates } from "./assignments";
import { newId } from "./ids";
import { refreshLocalStats } from "./stats-refresh";
import { T0, createTestCore, dbAvailable, insertUser, resetDb, truncateAll, type TestCore } from "./test/harness";
import { withTx } from "./tx";

const ok = await dbAvailable();

/** Tekrarlanabilir rastgele sayı (mulberry32). */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

describe.skipIf(!ok)("eşleştirme SQL'i (gerçek Postgres)", () => {
  let t: TestCore;
  const TOPICS: Topic[] = ["local_food", "nightlife", "route", "hidden_gem"];
  const DISTRICTS = ["kadikoy", "moda", "besiktas"];

  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
  });
  afterAll(async () => t?.close());
  beforeEach(async () => {
    await truncateAll(t);
    t.clock.set({ now: T0, cfg: DEMO_CONFIG });
    await insertUser(t, { id: "efe", city: "ankara" });
  });

  /** n lokal: rastgele semt, ilgi alanı ve (bazılarına) geçmiş yanıt süresi; görünüm yenilenir. */
  async function seedLocals(n: number, seed: number) {
    const r = rng(seed);
    const historyQ = newId();
    await t.handle.db.insert(questions).values({ id: historyQ, touristId: "efe", city: "istanbul", district: null, text: "Geçmiş soru", topic: "route", budget: "low", status: "answered" });
    for (let i = 0; i < n; i++) {
      const id = `l${String(i).padStart(3, "0")}`;
      await insertUser(t, {
        id,
        district: DISTRICTS[Math.floor(r() * DISTRICTS.length)]!,
        interests: TOPICS.filter(() => r() < 0.4),
        dailyLimit: 5,
      });
      if (r() < 0.7) {
        // gerçek saate göre dün (görünümün penceresi veritabanı saatine bağlı)
        const at = Date.now() - 86_400_000;
        await t.handle.db.insert(assignments).values({
          id: newId(), questionId: historyQ, localId: id, attempt: i + 1, assignedAt: new Date(at),
          deadline: new Date(at + 3 * 60_000), status: "answered", resolvedAt: new Date(at + Math.floor(r() * 150) * 60_000),
        });
      }
    }
    expect(await refreshLocalStats(t.ctx)).toBe(true);
  }

  const question = (topic: Topic, district: string | null): Question => ({
    id: "q", touristId: "efe", city: "istanbul", district, text: "Soru", topic, budget: "low",
    status: "pending", attemptCount: 0, currentAssignmentId: null, createdAt: T0,
  });

  it("SQL ön sıralaması domain sıralamasıyla aynı (3 tohum × 4 soru tipi)", async () => {
    for (const seed of [1, 2, 3]) {
      await truncateAll(t);
      await insertUser(t, { id: "efe", city: "ankara" });
      await seedLocals(40, seed);
      for (const [topic, district] of [["local_food", "kadikoy"], ["nightlife", null], ["route", "moda"], ["hidden_gem", "besiktas"]] as const) {
        const q = question(topic, district);
        const fromSql = await withTx(t.ctx, (tx) => loadCandidates(tx, q, []));
        const fromDomain = rankCandidates(q, fromSql, DEMO_CONFIG);
        expect(fromSql.map((c) => c.user.id), `tohum ${seed}, ${topic}/${district}`).toEqual(fromDomain.map((c) => c.user.id));
      }
    }
  });

  it("en iyi sayfanın hepsi kilitliyse sonraki sayfadan atanır, açık havuza düşmez", async () => {
    await seedLocals(CANDIDATE_PAGE + 5, 7);
    const q = question("local_food", "kadikoy");
    const top = (await withTx(t.ctx, (tx) => loadCandidates(tx, q, []))).map((c) => c.user.id);
    expect(top).toHaveLength(CANDIDATE_PAGE);

    // başka bir transaction ilk sayfanın bütün adaylarını kilitli tutarken soru sorulur
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let lockedReady!: () => void;
    const ready = new Promise<void>((r) => (lockedReady = r));
    const holder = t.handle.db.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(inArray(users.id, top)).for("update");
      lockedReady();
      await held;
    });
    await ready;
    try {
      const id = newId();
      const result = await withTx(t.ctx, async (tx) => {
        await tx.db.insert(questions).values({ id, touristId: "efe", city: "istanbul", district: "kadikoy", text: "Kadıköy'de yemek?", topic: "local_food", budget: "low" });
        return assignNext(tx, id, null);
      });
      expect(result.action).toBe("assigned");
      expect(top).not.toContain((result as { assignment: { localId: string } }).assignment.localId);
    } finally {
      release();
      await holder;
    }
  });

  it("local_stats yenilemesi: başka bir kopya yenilerken tur atlanır", async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let lockedReady!: () => void;
    const ready = new Promise<void>((r) => (lockedReady = r));
    const other = t.handle.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(7243001)`);
      lockedReady();
      await held;
    });
    await ready;
    expect(await refreshLocalStats(t.ctx)).toBe(false);
    release();
    await other;
    expect(await refreshLocalStats(t.ctx)).toBe(true);
  });
});
