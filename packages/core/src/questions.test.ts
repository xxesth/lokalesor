import type { AskQuestionInput } from "@lokale/contracts";
import { answers, assignments, notifications, questions } from "@lokale/db";
import { MINUTE } from "@lokale/domain";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { submitAnswer } from "./answers";
import { getInbox } from "./inbox";
import { askQuestion, getQuestionThread, listMyQuestions } from "./questions";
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

  it("moves a completed assignment to answered today and shows the answer in the thread", async () => {
    const { question, currentAssignment } = await askQuestion(t.ctx, "efe", input);
    const pending = await getInbox(t.ctx, "mert");
    expect(pending.capacity).toEqual({ used: 1, limit: 2 });
    expect(pending.pending[0]).toMatchObject({ assignment: { id: currentAssignment!.id }, touristName: "Efe" });
    expect((await getInbox(t.ctx, "visitor")).pending).toEqual([]);
    await expect(getQuestionThread(t.ctx, "visitor", question.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getQuestionThread(t.ctx, "efe", "missing")).rejects.toMatchObject({ code: "NOT_FOUND" });

    const data = { assignmentId: currentAssignment!.id, text: "Try the market near the pier.", templateId: null, archive: true };
    await expect(submitAnswer(t.ctx, "visitor", data)).rejects.toMatchObject({ code: "FORBIDDEN" });
    t.clock.set({ now: T0 + MINUTE });
    const answer = await submitAnswer(t.ctx, "mert", data);
    expect(answer).toMatchObject({ localId: "mert", archived: true, createdAt: T0 + MINUTE });

    const thread = await getQuestionThread(t.ctx, "efe", question.id);
    expect(thread.question.status).toBe("answered");
    expect(thread.currentAssignment).toBeNull();
    expect(thread.assignments[0]?.status).toBe("answered");
    expect(thread.items.at(-1)).toMatchObject({ type: "answer", answer, local: { id: "mert" } });
    expect(await getQuestionThread(t.ctx, "mert", question.id)).toEqual(thread);
    const inbox = await getInbox(t.ctx, "mert");
    expect(inbox.pending).toEqual([]);
    expect(inbox.answeredToday[0]).toMatchObject({ answer, responseMinutes: 1 });
    expect(inbox.capacity).toEqual(pending.capacity);
    expect(t.published.at(-1)).toContain("notifications:efe");
  });

  it("rejects an answer at the deadline and keeps expired assignments out of the inbox", async () => {
    const { currentAssignment } = await askQuestion(t.ctx, "efe", input);
    t.clock.set({ now: currentAssignment!.deadline });
    expect(await getInbox(t.ctx, "mert")).toMatchObject({ pending: [], capacity: { used: 1 } });
    await expect(submitAnswer(t.ctx, "mert", {
      assignmentId: currentAssignment!.id, text: "Too late to answer.", templateId: null, archive: false,
    })).rejects.toMatchObject({ code: "ASSIGNMENT_EXPIRED" });
    expect(await t.handle.db.select().from(answers)).toEqual([]);
  });

  it("stores one answer and one tourist notification for simultaneous submissions", async () => {
    const { currentAssignment } = await askQuestion(t.ctx, "efe", input);
    const submit = () => submitAnswer(t.ctx, "mert", {
      assignmentId: currentAssignment!.id, text: "Try the market near the pier.", templateId: null, archive: false,
    });
    const results = await Promise.allSettled([submit(), submit()]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(results.find(({ status }) => status === "rejected")).toMatchObject({ reason: { code: "ASSIGNMENT_CLOSED" } });
    expect(await t.handle.db.select().from(answers)).toHaveLength(1);
    expect(await t.handle.db.select().from(notifications).where(eq(notifications.kind, "answer_received"))).toHaveLength(1);
  });
});
