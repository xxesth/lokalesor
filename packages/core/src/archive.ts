import { RepoError, channel, type ArchivedAnswer, type Id, type LocalSummary } from "@lokale/contracts";
import { answers, questions, users, type Db } from "@lokale/db";
import { DAY } from "@lokale/domain";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { CoreContext } from "./context";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toAnswer, toUser } from "./mappers";
import { withTx } from "./tx";

export async function readLocalAnswers(db: Pick<Db, "select">, local: LocalSummary, recentArchivedOnly = false): Promise<ArchivedAnswer[]> {
  const query = db.select({
    questionId: questions.id,
    questionText: questions.text,
    topic: questions.topic,
    budget: questions.budget,
    district: questions.district,
    answer: answers,
    usefulCount: sql<number>`(select count(*)::int from ratings r where r.answer_id = answers.id and r.useful is true)`,
  }).from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .where(and(eq(answers.localId, local.id),
      recentArchivedOnly ? eq(answers.archived, true) : ne(answers.text, "(geçmiş cevap)"),
    ))
    .orderBy(desc(answers.createdAt), desc(answers.id));

  const rows = await (recentArchivedOnly ? query.limit(3) : query);
  return rows.map(({ answer, ...archive }) => ({
    ...archive,
    answer: toAnswer(answer),
    local,
  }));
}

export function listMyArchive(ctx: CoreContext, actorId: Id): Promise<ArchivedAnswer[]> {
  return withTx(ctx, async (tx) => {
    const since = new Date(tx.now - tx.cfg.statsWindowDays * DAY);
    const [row] = await tx.db.select({ user: users, median: medianForUserSince(since) })
      .from(users).where(eq(users.id, actorId));
    if (!row) return [];
    return readLocalAnswers(tx.db, toLocalSummary(toUser(row.user), roundedMedian(row.median)));
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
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
