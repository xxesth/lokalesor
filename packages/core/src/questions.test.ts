import type { AskQuestionInput } from "@lokale/contracts";
import { assignments, questions } from "@lokale/db";
import { MINUTE } from "@lokale/domain";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { askQuestion, listMyQuestions } from "./questions";
import { T0, createTestCore, dbAvailable, insertUser, resetDb, truncateAll, type TestCore } from "./test/harness";

const available = await dbAvailable();
const input: AskQuestionInput = {
  city: "istanbul", district: "kadikoy", text: "Where can I find an affordable dinner?", topic: "local_food", budget: "low",
};

describe.skipIf(!available)("questions with PostgreSQL", () => {
  let t: TestCore;

  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
  });

  afterAll(async () => t?.close());

  beforeEach(async () => {
    await truncateAll(t);
    t.clock.set({ now: T0 });
    await insertUser(t, { id: "efe", city: "ankara" });
    await insertUser(t, { id: "visitor", city: "ankara" });
    await insertUser(t, { id: "mert", district: "kadikoy", interests: ["local_food"] });
  });

  it("creates a question with its assignment and schedules the deadline after commit", async () => {
    const result = await askQuestion(t.ctx, "efe", input);
    const assigned = result.currentAssignment;
    expect(result.question).toMatchObject({ touristId: "efe", status: "assigned", attemptCount: 1, createdAt: T0 });
    expect(assigned).toMatchObject({
      localId: "mert", local: { id: "mert", name: "Mert", medianResponseMinutes: null }, status: "pending",
    });
    expect(assigned?.local).not.toHaveProperty("email");
    expect(result.question.currentAssignmentId).toBe(assigned?.id);
    expect(t.scheduled).toEqual([{ assignmentId: assigned?.id, deadline: assigned?.deadline }]);
    expect(await listMyQuestions(t.ctx, "efe")).toEqual([result]);
  });

  it("returns a question in the open pool when no local is available", async () => {
    const result = await askQuestion(t.ctx, "efe", { ...input, city: "izmir", district: null });
    expect(result).toMatchObject({
      question: { status: "open_pool", attemptCount: 0, currentAssignmentId: null },
      currentAssignment: null,
    });
    expect(t.scheduled).toHaveLength(0);
    expect(t.published[0]).toContain("pool:izmir");
  });

  it("lists only the owner's questions, newest first, with the current pending assignment", async () => {
    const first = await askQuestion(t.ctx, "efe", input);
    await t.handle.db.update(assignments).set({ status: "answered", resolvedAt: new Date(T0 + 12 * MINUTE) })
      .where(eq(assignments.questionId, first.question.id));
    await t.handle.db.update(questions).set({ status: "answered" }).where(eq(questions.id, first.question.id));
    t.clock.set({ now: T0 + 20 * MINUTE });
    const second = await askQuestion(t.ctx, "efe", input);
    const other = await askQuestion(t.ctx, "visitor", { ...input, city: "izmir" });

    const results = await listMyQuestions(t.ctx, "efe");
    expect(results.map(({ question }) => question.id)).toEqual([second.question.id, first.question.id]);
    expect(results[0]?.currentAssignment?.local.medianResponseMinutes).toBe(12);
    expect(results[1]?.currentAssignment).toBeNull();
    expect(await listMyQuestions(t.ctx, "visitor")).toEqual([other]);
  });
});
