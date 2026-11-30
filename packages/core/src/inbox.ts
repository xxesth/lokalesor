import { RepoError, type Id, type InboxView } from "@lokale/contracts";
import { answers, assignments, questions, users } from "@lokale/db";
import { MINUTE } from "@lokale/domain";
import { and, asc, desc, eq, gte, gt, lte, sql } from "drizzle-orm";
import type { CoreContext } from "./context";
import { assignedTodayForUser, localDayStart } from "./local-day";
import { answerEditedAt, toAnswer, toAssignment, toQuestion } from "./mappers";
import { withTx } from "./tx";

export function getInbox(ctx: CoreContext, actorId: Id): Promise<InboxView> {
  return withTx(ctx, async (tx) => {
    const now = new Date(tx.now);
    const [capacity] = await tx.db
      .select({ used: assignedTodayForUser(tx.now, tx.tz), limit: users.dailyLimit })
      .from(users).where(eq(users.id, actorId));
    if (!capacity) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");

    const pendingRows = await tx.db.select({
      assignment: assignments, question: questions, touristName: users.name, touristColor: users.color,
    }).from(assignments)
      .innerJoin(questions, eq(questions.id, assignments.questionId))
      .innerJoin(users, eq(users.id, questions.touristId))
      .where(and(eq(assignments.localId, actorId), eq(assignments.status, "pending"), gt(assignments.deadline, now)))
      .orderBy(asc(assignments.deadline), asc(assignments.id));

    const responseAssignment = tx.db.select({ assignedAt: assignments.assignedAt }).from(assignments)
      .where(and(eq(assignments.questionId, answers.questionId), eq(assignments.localId, answers.localId), eq(assignments.status, "answered")))
      .orderBy(desc(assignments.attempt)).limit(1).as("response_assignment");
    const answeredRows = await tx.db.select({
      answer: answers, editedAt: answerEditedAt, question: questions, touristName: users.name, assignedAt: responseAssignment.assignedAt,
    }).from(answers)
      .innerJoin(questions, eq(questions.id, answers.questionId))
      .innerJoin(users, eq(users.id, questions.touristId))
      .leftJoinLateral(responseAssignment, sql`true`)
      .where(and(eq(answers.localId, actorId), gte(answers.createdAt, localDayStart(tx.now, tx.tz)), lte(answers.createdAt, now)))
      .orderBy(desc(answers.createdAt), desc(answers.id));

    return {
      capacity: { used: Number(capacity.used), limit: capacity.limit },
      pending: pendingRows.map(({ assignment, question, ...tourist }) => ({
        assignment: toAssignment(assignment), question: toQuestion(question), ...tourist,
      })),
      answeredToday: answeredRows.map(({ answer, editedAt, question, touristName, assignedAt }) => ({
        answer: toAnswer(answer, editedAt), question: toQuestion(question), touristName,
        responseMinutes: assignedAt ? Math.max(1, Math.round((answer.createdAt.getTime() - assignedAt.getTime()) / MINUTE)) : 0,
      })),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
