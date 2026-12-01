import type { Id } from "@lokale/contracts";
import { answers, assignments, ratings, type Db } from "@lokale/db";
import { and, eq, gte, ne, sql } from "drizzle-orm";

export async function readLocalRatingCounts(db: Pick<Db, "select">, localId: Id) {
  const [counts] = await db.select({
    answered: sql<number>`count(distinct ${answers.id})::int`,
    rated: sql<number>`count(${ratings.useful})::int`,
    useful: sql<number>`count(*) filter (where ${ratings.useful} is true)::int`,
  }).from(answers).leftJoin(ratings, eq(ratings.answerId, answers.id)).where(eq(answers.localId, localId));
  return counts!;
}

export async function readLocalResponseRate(db: Pick<Db, "select">, localId: Id, since: Date, windowHours: number) {
  const [counts] = await db.select({
    decided: sql<number>`count(*)::int`,
    timely: sql<number>`count(*) filter (where ${assignments.status} = 'answered'
      and ${assignments.resolvedAt} - ${assignments.assignedAt} <= ${windowHours} * interval '1 hour')::int`,
  }).from(assignments).where(and(
    eq(assignments.localId, localId), gte(assignments.assignedAt, since), ne(assignments.status, "pending"),
  ));
  return counts!.decided ? counts!.timely / counts!.decided : null;
}
