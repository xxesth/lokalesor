import { answers, assignments, blocks, notifications, questions } from "@lokale/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getInbox } from "./inbox";
import { answerFromPool, listOpenPool } from "./pool";
import { getQuestionThread } from "./questions";
import { T0, createTestCore, dbAvailable, insertUser, resetDb, truncateAll, type TestCore } from "./test/harness";

const available = await dbAvailable();

describe.skipIf(!available)("open pool with PostgreSQL", () => {
  let t: TestCore;
  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
  });
  afterAll(async () => t?.close());
  beforeEach(async () => {
    await truncateAll(t);
    t.clock.set({ now: T0 });
    for (const id of ["mert", "nevin", "efe", "incoming", "outgoing"]) {
      await insertUser(t, { id });
    }
    await insertUser(t, { id: "outside", city: "ankara" });
  });

  const pooled = (id: string, touristId: string, city = "istanbul", pooledAt: Date | null = new Date(T0)) =>
    t.handle.db.insert(questions).values({
      id, touristId, city, text: "Where can I find dinner tonight?", topic: "local_food", budget: "low",
      status: "open_pool", pooledAt, createdAt: new Date(T0 - 1000),
    });
  const answer = (questionId: string) => ({
    questionId, text: "Try the market near the pier.", templateId: null, archive: true,
  });

  it("lists eligible questions oldest first and enforces the same permissions on writes", async () => {
    await pooled("newer", "efe");
    await pooled("older", "efe", "istanbul", null);
    await pooled("wrong-city", "efe", "ankara");
    await pooled("own", "mert");
    await pooled("incoming-block", "incoming");
    await pooled("outgoing-block", "outgoing");
    await t.handle.db.insert(blocks).values([
      { blockerId: "incoming", blockedId: "mert" },
      { blockerId: "mert", blockedId: "outgoing" },
    ]);
    const pool = await listOpenPool(t.ctx, "mert");
    expect(pool.map((item) => item.question.id)).toEqual(["older", "newer"]);
    expect(pool[0]).toMatchObject({ pooledAt: T0 - 1000, touristName: "Efe" });
    for (const id of ["wrong-city", "own", "incoming-block", "outgoing-block"]) {
      await expect(answerFromPool(t.ctx, "mert", answer(id))).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    await expect(answerFromPool(t.ctx, "mert", answer("missing"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await t.handle.db.select().from(answers)).toEqual([]);
  });

  it("only accepts the first answer and leaves daily assignment capacity untouched", async () => {
    await pooled("question", "efe");
    const results = await Promise.allSettled([
      answerFromPool(t.ctx, "mert", answer("question")),
      answerFromPool(t.ctx, "nevin", answer("question")),
    ]);
    const winners = results.filter((result) => result.status === "fulfilled");
    expect(winners).toHaveLength(1);
    expect(results.find(({ status }) => status === "rejected")).toMatchObject({ reason: { code: "QUESTION_CLOSED" } });
    const saved = winners[0]!.value;
    expect(await t.handle.db.select().from(assignments)).toEqual([]);
    expect(await t.handle.db.select().from(answers)).toHaveLength(1);
    expect(await t.handle.db.select().from(notifications).where(eq(notifications.kind, "answer_received"))).toHaveLength(1);
    expect(await listOpenPool(t.ctx, saved.localId)).toEqual([]);
    expect(t.scheduled).toEqual([]);
    expect(t.published).toHaveLength(1);
    expect(t.published[0]).toContain("pool:istanbul");
    const inbox = await getInbox(t.ctx, saved.localId);
    expect(inbox.capacity.used).toBe(0);
    expect(inbox.answeredToday[0]).toMatchObject({ answer: saved, responseMinutes: 0 });
    expect((await getQuestionThread(t.ctx, "efe", "question")).question.status).toBe("answered");
    expect((await getQuestionThread(t.ctx, saved.localId, "question")).items.at(-1))
      .toMatchObject({ type: "answer", answer: saved });
  });
});
