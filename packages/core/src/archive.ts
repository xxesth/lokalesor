import { RepoError, channel, type ArchivedAnswer, type Id } from "@lokale/contracts";
import { answers, questions, users } from "@lokale/db";
import { DAY } from "@lokale/domain";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { CoreContext } from "./context";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toAnswer, toUser } from "./mappers";
import { withTx } from "./tx";

export async function listMyArchive(ctx: CoreContext, actorId: Id): Promise<ArchivedAnswer[]> {
  const { now, cfg } = await ctx.runtime.load();
  const since = new Date(now - cfg.statsWindowDays * DAY);
  const rows = await ctx.db.select({
    questionId: questions.id,
    questionText: questions.text,
    topic: questions.topic,
    budget: questions.budget,
    district: questions.district,
    answer: answers,
    local: users,
    median: medianForUserSince(since),
    usefulCount: sql<number>`(select count(*)::int from ratings r where r.answer_id = answers.id and r.useful is true)`,
  }).from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .innerJoin(users, eq(users.id, answers.localId))
    .where(and(eq(answers.localId, actorId), ne(answers.text, "(geçmiş cevap)")))
    .orderBy(desc(answers.createdAt), desc(answers.id));

  return rows.map(({ answer, local, median, ...archive }) => ({
    ...archive,
    answer: toAnswer(answer),
    local: toLocalSummary(toUser(local), roundedMedian(median)),
  }));
}

export function setArchived(ctx: CoreContext, actorId: Id, answerId: Id, archived: boolean): Promise<void> {
  return withTx(ctx, async (tx) => {
    const [answer] = await tx.db.select({
      localId: answers.localId, questionId: answers.questionId, archived: answers.archived,
    }).from(answers).where(eq(answers.id, answerId)).for("update");
    if (!answer) throw new RepoError("NOT_FOUND", "Answer not found.");
    if (answer.localId !== actorId) throw new RepoError("FORBIDDEN", "Only the answer author can change its archive status.");
    if (answer.archived === archived) return;

    await tx.db.update(answers).set({ archived }).where(eq(answers.id, answerId));
    tx.publish(channel.question(answer.questionId));
  });
}
