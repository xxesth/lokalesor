import type { Id } from "@lokale/contracts";
import { answers, assignments, questions, type Db } from "@lokale/db";
import { and, eq, exists, or } from "drizzle-orm";

export function canReadQuestion(db: Pick<Db, "select">, actorId: Id) {
  return or(
    eq(questions.touristId, actorId),
    exists(db.select({ id: assignments.id }).from(assignments)
      .where(and(eq(assignments.questionId, questions.id), eq(assignments.localId, actorId)))),
    exists(db.select({ id: answers.id }).from(answers)
      .where(and(eq(answers.questionId, questions.id), eq(answers.localId, actorId)))),
  );
}
