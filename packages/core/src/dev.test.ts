import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildDemoSeed, DEMO_HISTORY_TOURIST_ID } from "@lokale/domain";
import { listMyArchive } from "./archive";
import { seedDemoData } from "./demo-seed";
import { configureDev, getDevState, resetDevDemo } from "./dev";
import { getInbox } from "./inbox";
import { getLocalProfile } from "./profiles";
import { listOpenPool } from "./pool";
import { askQuestion, listMyQuestions } from "./questions";
import { RUNTIME_KEY } from "./runtime";
import { findDemoUser, listDemoUsers, seedDemoUsers } from "./sessions";
import { createTestCore, dbAvailable, resetDb, T0, type TestCore } from "./test/harness";

describe.skipIf(!(await dbAvailable()))("demo runtime controls", () => {
  let t: TestCore;
  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
    await seedDemoUsers(t.handle.db, T0);
  });
  afterAll(async () => { await t?.close(); });

  it("changes new deadlines, sweeps an expired assignment after advancing time, and clears the offsets on reset", async () => {
    const initial = await t.ctx.runtime.load();
    const fiveMinutes = 5 * 60_000;
    const redis = {
      status: "ready" as const,
      hset: vi.fn(async () => {
        t.clock.set({ cfg: { ...initial.cfg, reassignAfterMinutes: 5 } });
        return 1;
      }),
      hincrby: vi.fn(async () => {
        t.clock.set({ now: T0 + fiveMinutes, offsetMs: fiveMinutes });
        return fiveMinutes;
      }),
      del: vi.fn(async () => {
        t.clock.set({ ...initial, offsetMs: 0 });
        return 1;
      }),
    };
    const core = { ctx: t.ctx, redis };
    await configureDev(core, { reassignAfterMinutes: 5 });
    expect(redis.hset).toHaveBeenCalledWith(RUNTIME_KEY, "reassignAfterMinutes", 5);
    const asked = await askQuestion(t.ctx, "efe", {
      city: "istanbul", district: null, topic: "local_food", budget: "low", text: "Uygun fiyatlı yemek için nereye gidebilirim?",
    });
    expect(asked.currentAssignment?.deadline).toBe(T0 + fiveMinutes);
    await configureDev(core, { advanceMs: fiveMinutes });
    expect(redis.hincrby).toHaveBeenCalledWith(RUNTIME_KEY, "offsetMs", fiveMinutes);
    const state = await getDevState(t.ctx);
    expect(state.offsetMs).toBe(fiveMinutes);
    expect(state.assignments).toContainEqual(expect.objectContaining({ id: asked.currentAssignment?.id, status: "expired" }));
    expect(state.assignments).toContainEqual(expect.objectContaining({ attempt: 2, status: "pending" }));
    await resetDevDemo(core);
    expect(redis.del).toHaveBeenCalledWith(RUNTIME_KEY);
    expect(await getDevState(t.ctx)).toMatchObject({ offsetMs: 0, assignments: [] });
    const seed = buildDemoSeed(T0);
    const touristQuestionIds = seed.questions.filter(({ touristId }) => touristId === "efe").map(({ id }) => id).sort();
    const ownQuestions = () => listMyQuestions(t.ctx, "efe").then((items) => items.map(({ question }) => question.id).sort());
    expect(await ownQuestions()).toEqual(touristQuestionIds);
    expect(await listOpenPool(t.ctx, "mert")).toHaveLength(2);
    expect((await listMyArchive(t.ctx, "mert")).map(({ answer }) => answer.id).sort())
      .toEqual(seed.answers.filter((answer) => answer.localId === "mert" && answer.archived).map(({ id }) => id).sort());
    expect((await getInbox(t.ctx, "mert")).capacity.used).toBe(0);
    expect((await getLocalProfile(t.ctx, "mert")).stats.answeredCount).toBeGreaterThan(3);
    expect(await findDemoUser(t.handle.db, DEMO_HISTORY_TOURIST_ID)).toBeNull();
    expect((await listDemoUsers(t.handle.db)).map(({ id }) => id)).not.toContain(DEMO_HISTORY_TOURIST_ID);
    await seedDemoData(t.handle.db, T0);
    expect(await ownQuestions()).toEqual(touristQuestionIds);
    const next = await askQuestion(t.ctx, "efe", {
      city: "istanbul", district: "kadikoy", topic: "local_food", budget: "low", text: "Kadıköy'de hesaplı bir lokanta nerede?",
    });
    expect(next.currentAssignment?.localId).toBe("mert");
  });
});
