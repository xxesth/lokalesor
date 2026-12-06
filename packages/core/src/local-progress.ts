import { LOCAL_BADGES, type Id, type LocalProgress } from "@lokale/contracts";
import { answers, questions, systemMessages, type Db } from "@lokale/db";
import { DEMO_HISTORY_TOURIST_ID, LOCAL_BADGE_LABELS, computeLocalProgress, messages } from "@lokale/domain";
import { and, eq, ne, sql } from "drizzle-orm";
import { usefulCount } from "./answer-like-count";
import type { Tx } from "./tx";
import { notify } from "./writes";

export async function trackBadgeProgress(tx: Tx, userId: Id, questionId: Id) {
  // Serialize progress changes for the recipient, including different answers that earn XP concurrently.
  await tx.db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`badge-progress:${userId}`}, 0))`);
  const before = (await readLocalProgress(tx.db, userId)).badges;
  return async () => {
    if (before.length === LOCAL_BADGES.length) return;
    const after = (await readLocalProgress(tx.db, userId)).badges;
    for (const badge of after) {
      if (before.includes(badge)) continue;
      await notify(tx, {
        id: `badge:${userId}:${badge}`, userId, kind: "badge_earned", questionId,
        text: messages.badgeEarned(LOCAL_BADGE_LABELS[badge].name), actorId: null,
      });
    }
  };
}

export async function readLocalProgress(db: Pick<Db, "select" | "$count">, localId: Id): Promise<LocalProgress> {
  const poolHistory = db.select({ one: sql`1` }).from(systemMessages)
    .where(and(eq(systemMessages.questionId, questions.id), eq(systemMessages.kind, "open_pool")));
  const [counts] = await db.select({
    answers: sql<number>`count(*)::int`,
    usefulVotes: sql<number>`coalesce(sum(${usefulCount}), 0)::int`,
    travelers: sql<number>`count(distinct ${questions.touristId})::int`,
    poolAnswers: sql<number>`(count(*) filter (where ${questions.pooledAt} is not null or exists (${poolHistory})))::int`,
    asked: db.$count(questions, eq(questions.touristId, localId)),
  }).from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .where(and(eq(answers.localId, localId), ne(questions.touristId, DEMO_HISTORY_TOURIST_ID), ne(questions.touristId, localId)));
  return computeLocalProgress(counts!);
}
