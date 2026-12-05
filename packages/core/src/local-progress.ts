import type { Id, LocalProgress } from "@lokale/contracts";
import { answers, questions, ratings, systemMessages, type Db } from "@lokale/db";
import { DEMO_HISTORY_TOURIST_ID, computeLocalProgress } from "@lokale/domain";
import { and, eq, ne, sql } from "drizzle-orm";

export async function readLocalProgress(db: Pick<Db, "select" | "$count">, localId: Id): Promise<LocalProgress> {
  const poolHistory = db.select({ one: sql`1` }).from(systemMessages)
    .where(and(eq(systemMessages.questionId, questions.id), eq(systemMessages.kind, "open_pool")));
  const [counts] = await db.select({
    answers: sql<number>`count(*)::int`,
    usefulVotes: sql<number>`(count(*) filter (where ${ratings.useful} is true))::int`,
    travelers: sql<number>`count(distinct ${questions.touristId})::int`,
    poolAnswers: sql<number>`(count(*) filter (where ${questions.pooledAt} is not null or exists (${poolHistory})))::int`,
    asked: db.$count(questions, eq(questions.touristId, localId)),
  }).from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .leftJoin(ratings, and(eq(ratings.answerId, answers.id), eq(ratings.touristId, questions.touristId)))
    .where(and(eq(answers.localId, localId), ne(questions.touristId, DEMO_HISTORY_TOURIST_ID), ne(questions.touristId, localId)));
  return computeLocalProgress(counts!);
}
