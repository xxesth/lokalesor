import { RepoError, channel, type Answer, type AnswerPatch, type Id, type Question, type RateAnswerInput, type Rating, type SubmitAnswerInput, type User } from "@lokale/contracts";
import { answers, assignments, questions, ratings, users } from "@lokale/db";
import { localScoreFromRatings, messages } from "@lokale/domain";
import { eq } from "drizzle-orm";
import type { CoreContext } from "./context";
import { newId } from "./ids";
import { trackBadgeProgress } from "./local-progress";
import { readLocalRatingCounts } from "./local-stats";
import { toAnswer, toRating } from "./mappers";
import { withTx, type Tx } from "./tx";
import { addSystemMessage, notify } from "./writes";

export async function insertAnswer(
  tx: Tx, questionId: Id, localId: Id, input: Pick<SubmitAnswerInput, "text" | "templateId" | "archive">,
): Promise<Answer | null> {
  const badges = await trackBadgeProgress(tx, localId, questionId);
  const [row] = await tx.db.insert(answers).values({
    id: newId(), questionId, localId, text: input.text,
    templateId: input.templateId, archived: input.archive, createdAt: new Date(tx.now),
  }).onConflictDoNothing({ target: answers.questionId }).returning();
  if (!row) return null;
  await badges();
  return toAnswer(row);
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
    if (!assignment) throw new RepoError("NOT_FOUND", "Atama bulunamadı.");
    if (assignment.localId !== actorId) throw new RepoError("FORBIDDEN", "Bu soru sana atanmamış.");
    if (assignment.status !== "pending") throw new RepoError("ASSIGNMENT_CLOSED", "Bu soru artık sende değil.");
    if (assignment.deadline.getTime() <= tx.now) throw new RepoError("ASSIGNMENT_EXPIRED", "Cevaplama süresi doldu.");

    const [question] = await tx.db.select().from(questions).where(eq(questions.id, assignment.questionId)).for("update");
    if (!question || question.status !== "assigned" || question.currentAssignmentId !== assignment.id) {
      throw new RepoError("ASSIGNMENT_CLOSED", "Bu soru artık sende değil.");
    }
    const [local] = await tx.db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, actorId));
    if (!local) throw new Error("The assigned local could not be read.");

    const answer = await insertAnswer(tx, question.id, actorId, input);
    if (!answer) throw new RepoError("ASSIGNMENT_CLOSED", "Bu soruyu başka bir lokal cevapladı.");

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
    if (!answer) throw new RepoError("NOT_FOUND", "Cevap bulunamadı.");
    if (answer.touristId !== actor.id) throw new RepoError("FORBIDDEN", "Sadece soruyu soran değerlendirebilir.");

    const badges = input.useful === true ? await trackBadgeProgress(tx, answer.localId, answer.questionId) : undefined;
    const [rating] = await tx.db.insert(ratings).values({
      id: newId(), answerId: answer.id, touristId: actor.id, useful: input.useful,
      upToDate: input.upToDate, trustworthy: input.trustworthy, createdAt: new Date(tx.now),
    }).onConflictDoNothing({ target: [ratings.answerId, ratings.touristId] }).returning();
    if (!rating) throw new RepoError("ALREADY_RATED", "Bu cevabı zaten değerlendirdin.");

    tx.publish(channel.question(answer.questionId));
    if (input.useful === true) {
      await badges?.();
      await notify(tx, {
        userId: answer.localId, kind: "answer_rated", questionId: answer.questionId,
        text: messages.answerRated(actor.name), actorId: actor.id,
      });
    }

    const { useful, rated } = await readLocalRatingCounts(tx.db, answer.localId);
    return { rating: toRating(rating), localScore: localScoreFromRatings(useful, rated) };
  });
}

export function updateAnswer(ctx: CoreContext, actorId: Id, answerId: Id, patch: AnswerPatch): Promise<Answer> {
  return withTx(ctx, async (tx) => {
    const [answer] = await tx.db.select().from(answers).where(eq(answers.id, answerId)).for("update");
    if (!answer) throw new RepoError("NOT_FOUND", "Cevap bulunamadı.");
    if (answer.localId !== actorId) throw new RepoError("FORBIDDEN", "Bu cevabı sadece yazan kişi düzenleyebilir.");

    const archived = patch.archived ?? answer.archived;
    const text = patch.text ?? answer.text;
    // Metin gerçekten değişmediyse "düzenlendi" işareti konmaz (ADR-033).
    const editedAt = text !== answer.text ? new Date(tx.now) : answer.editedAt;
    if (text === answer.text && archived === answer.archived) return toAnswer(answer);

    const [updated] = await tx.db.update(answers).set({ text, archived, editedAt }).where(eq(answers.id, answerId)).returning();
    tx.publish(channel.question(answer.questionId));
    return toAnswer(updated!);
  });
}
