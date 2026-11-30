import { RepoError, channel, type Answer, type Id, type Question, type RateAnswerInput, type Rating, type SubmitAnswerInput, type User } from "@lokale/contracts";
import { answers, assignments, questions, ratings, users } from "@lokale/db";
import { localScoreFromRatings, messages } from "@lokale/domain";
import { eq, sql } from "drizzle-orm";
import type { CoreContext } from "./context";
import { newId } from "./ids";
import { toAnswer, toRating } from "./mappers";
import { withTx, type Tx } from "./tx";
import { addSystemMessage, notify } from "./writes";

export async function insertAnswer(
  tx: Tx, questionId: Id, localId: Id, input: Pick<SubmitAnswerInput, "text" | "templateId" | "archive">,
): Promise<Answer | null> {
  const [row] = await tx.db.insert(answers).values({
    id: newId(), questionId, localId, text: input.text,
    templateId: input.templateId, archived: input.archive, createdAt: new Date(tx.now),
  }).onConflictDoNothing({ target: answers.questionId }).returning();
  return row ? toAnswer(row) : null;
}

export async function completeAnswer(tx: Tx, question: Pick<Question, "id" | "touristId">, local: Pick<User, "id" | "name">): Promise<void> {
  await tx.db.update(questions).set({ status: "answered" }).where(eq(questions.id, question.id));
  await addSystemMessage(tx, question.id, "answered", messages.answered(local.name));
  await notify(tx, {
    userId: question.touristId, kind: "answer_received", questionId: question.id,
    text: messages.notifyAnswerReceived(local.name), actorId: local.id,
  });
  tx.publish(channel.inbox(local.id));
}

export function submitAnswer(ctx: CoreContext, actorId: Id, input: SubmitAnswerInput): Promise<Answer> {
  return withTx(ctx, async (tx) => {
    // Take locks in the same order as reassignment: assignment first, then question.
    const [assignment] = await tx.db.select().from(assignments).where(eq(assignments.id, input.assignmentId)).for("update");
    if (!assignment) throw new RepoError("NOT_FOUND", "Assignment not found.");
    if (assignment.localId !== actorId) throw new RepoError("FORBIDDEN", "This question is assigned to another local.");
    if (assignment.status !== "pending") throw new RepoError("ASSIGNMENT_CLOSED", "This assignment is closed.");
    if (assignment.deadline.getTime() <= tx.now) throw new RepoError("ASSIGNMENT_EXPIRED", "The answer deadline has passed.");

    const [question] = await tx.db.select().from(questions).where(eq(questions.id, assignment.questionId)).for("update");
    if (!question || question.status !== "assigned" || question.currentAssignmentId !== assignment.id) {
      throw new RepoError("ASSIGNMENT_CLOSED", "This assignment is no longer active.");
    }
    const [local] = await tx.db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, actorId));
    if (!local) throw new Error("The assigned local could not be read.");

    const answer = await insertAnswer(tx, question.id, actorId, input);
    if (!answer) throw new RepoError("ASSIGNMENT_CLOSED", "This question already has an answer.");

    await tx.db.update(assignments).set({ status: "answered", resolvedAt: new Date(tx.now) }).where(eq(assignments.id, assignment.id));
    await completeAnswer(tx, question, local);
    return answer;
  });
}

export function rateAnswer(ctx: CoreContext, actor: Pick<User, "id" | "name">, input: RateAnswerInput): Promise<{ rating: Rating; localScore: number | null }> {
  return withTx(ctx, async (tx) => {
    const [answer] = await tx.db.select({
      id: answers.id, localId: answers.localId, questionId: questions.id, touristId: questions.touristId,
    }).from(answers).innerJoin(questions, eq(questions.id, answers.questionId)).where(eq(answers.id, input.answerId));
    if (!answer) throw new RepoError("NOT_FOUND", "Answer not found.");
    if (answer.touristId !== actor.id) throw new RepoError("FORBIDDEN", "Only the person who asked the question can rate its answer.");

    const [rating] = await tx.db.insert(ratings).values({
      id: newId(), answerId: answer.id, touristId: actor.id, useful: input.useful,
      upToDate: input.upToDate, trustworthy: input.trustworthy, createdAt: new Date(tx.now),
    }).onConflictDoNothing({ target: [ratings.answerId, ratings.touristId] }).returning();
    if (!rating) throw new RepoError("ALREADY_RATED", "You have already rated this answer.");

    tx.publish(channel.question(answer.questionId));
    if (input.useful === true) {
      await notify(tx, {
        userId: answer.localId, kind: "answer_rated", questionId: answer.questionId,
        text: messages.answerRated(actor.name), actorId: actor.id,
      });
    }

    const [counts] = await tx.db.select({
      useful: sql<number>`count(*) filter (where ${ratings.useful} is true)::int`,
      rated: sql<number>`count(${ratings.useful})::int`,
    }).from(answers).innerJoin(ratings, eq(ratings.answerId, answers.id)).where(eq(answers.localId, answer.localId));

    return { rating: toRating(rating), localScore: localScoreFromRatings(counts!.useful, counts!.rated) };
  });
}
