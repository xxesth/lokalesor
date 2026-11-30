import { RepoError, channel, type Answer, type Id, type PoolAnswerInput, type PoolItem } from "@lokale/contracts";
import { questions, users } from "@lokale/db";
import { and, asc, eq, ne, notInArray, sql } from "drizzle-orm";
import { completeAnswer, insertAnswer } from "./answers";
import { blockedWith } from "./assignments";
import type { CoreContext } from "./context";
import { toQuestion } from "./mappers";
import { withTx, type Tx } from "./tx";

async function readLocal(tx: Tx, actorId: Id) {
  const [local] = await tx.db.select({ id: users.id, name: users.name, homeCity: users.homeCity })
    .from(users).where(eq(users.id, actorId));
  if (!local) throw new RepoError("UNAUTHENTICATED", "Sign in to continue.");
  return local;
}

export function listOpenPool(ctx: CoreContext, actorId: Id): Promise<PoolItem[]> {
  return withTx(ctx, async (tx) => {
    const local = await readLocal(tx, actorId);
    const blocked = await blockedWith(tx, actorId);
    const rows = await tx.db.select({
      question: questions, touristName: users.name, touristColor: users.color,
    }).from(questions).innerJoin(users, eq(users.id, questions.touristId))
      .where(and(
        eq(questions.status, "open_pool"), eq(questions.city, local.homeCity), ne(questions.touristId, actorId),
        blocked.length ? notInArray(questions.touristId, blocked) : undefined,
      )).orderBy(asc(sql`coalesce(${questions.pooledAt}, ${questions.createdAt})`), asc(questions.id));
    return rows.map(({ question, touristName, touristColor }) => ({
      question: toQuestion(question), touristName, touristColor,
      pooledAt: (question.pooledAt ?? question.createdAt).getTime(),
    }));
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export function answerFromPool(ctx: CoreContext, actorId: Id, input: PoolAnswerInput): Promise<Answer> {
  return withTx(ctx, async (tx) => {
    const [question] = await tx.db.select().from(questions).where(eq(questions.id, input.questionId)).for("update");
    if (!question) throw new RepoError("NOT_FOUND", "Question not found.");
    if (question.status !== "open_pool") throw new RepoError("QUESTION_CLOSED", "This question is no longer in the open pool.");

    const local = await readLocal(tx, actorId);
    if (question.touristId === actorId || question.city !== local.homeCity || (await blockedWith(tx, actorId)).includes(question.touristId)) {
      throw new RepoError("FORBIDDEN", "You cannot answer this question.");
    }
    const answer = await insertAnswer(tx, question.id, actorId, input);
    if (!answer) throw new RepoError("QUESTION_CLOSED", "This question already has an answer.");

    await completeAnswer(tx, question, local);
    tx.publish(channel.pool(question.city));
    return answer;
  });
}
