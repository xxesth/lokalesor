import { RepoError, channel, type AnswerLikes, type Id } from "@lokale/contracts";
import { answerLikes, answers, questions, ratings } from "@lokale/db";
import { eq, sql } from "drizzle-orm";
import { usefulCount } from "./answer-like-count";
import type { CoreContext } from "./context";
import { trackBadgeProgress } from "./local-progress";
import { canReadQuestion } from "./question-access";
import { withTx } from "./tx";

export function likedByViewer(viewerId?: Id) {
  if (viewerId === undefined) return sql<boolean>`false`;
  return sql<boolean>`(
    exists (select 1 from ${answerLikes} where ${answerLikes.answerId} = ${answers.id} and ${answerLikes.userId} = ${viewerId})
    or exists (select 1 from ${ratings} where ${ratings.answerId} = ${answers.id}
      and ${ratings.touristId} = ${viewerId} and ${ratings.useful} is true)
  )`;
}

export function likeAnswer(ctx: CoreContext, actorId: Id, answerId: Id): Promise<AnswerLikes> {
  return withTx(ctx, async (tx) => {
    const [answer] = await tx.db.select({
      id: answers.id, localId: answers.localId, questionId: answers.questionId,
      canRead: sql<boolean>`(${answers.archived} or ${canReadQuestion(tx.db, actorId)})`,
      likedByMe: likedByViewer(actorId),
    }).from(answers).innerJoin(questions, eq(questions.id, answers.questionId))
      .where(eq(answers.id, answerId)).for("no key update", { of: answers });
    if (!answer) throw new RepoError("NOT_FOUND", "Cevap bulunamadı.");
    if (!answer.canRead) throw new RepoError("FORBIDDEN", "Bu cevabı göremezsin.");
    if (answer.localId === actorId) throw new RepoError("FORBIDDEN", "Kendi cevabını beğenemezsin.");

    if (!answer.likedByMe) {
      const badges = await trackBadgeProgress(tx, answer.localId, answer.questionId);
      const [created] = await tx.db.insert(answerLikes).values({ answerId, userId: actorId })
        .onConflictDoNothing().returning({ answerId: answerLikes.answerId });
      if (created) {
        await badges();
        tx.publish(channel.question(answer.questionId));
        tx.publish(channel.inbox(answer.localId));
      }
    }
    const [result] = await tx.db.select({ usefulCount }).from(answers).where(eq(answers.id, answerId));
    return { usefulCount: result!.usefulCount, likedByMe: true };
  });
}
