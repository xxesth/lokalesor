import { RepoError, channel, type Answer, type Id, type PoolAnswerInput, type PoolItem } from "@lokale/contracts";
import { questions, users } from "@lokale/db";
import { DEMO_HISTORY_TOURIST_ID } from "@lokale/domain";
import { and, asc, eq, ne, notInArray, sql } from "drizzle-orm";
import { completeAnswer, insertAnswer } from "./answers";
import { blockedWith } from "./assignments";
import type { CoreContext } from "./context";
import { toQuestion } from "./mappers";
import { withTx, type Tx } from "./tx";

async function readLocal(tx: Tx, actorId: Id) {
  const [local] = await tx.db.select({ id: users.id, name: users.name, homeCity: users.homeCity })
    .from(users).where(eq(users.id, actorId));
  if (!local) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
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
        ne(questions.touristId, DEMO_HISTORY_TOURIST_ID),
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
    if (!question) throw new RepoError("NOT_FOUND", "Soru bulunamadı.");
    if (question.status !== "open_pool") throw new RepoError("QUESTION_CLOSED", "Bu soru artık açık havuzda değil.");

    const local = await readLocal(tx, actorId);
    if (question.touristId === DEMO_HISTORY_TOURIST_ID || question.touristId === actorId
      || question.city !== local.homeCity || (await blockedWith(tx, actorId)).includes(question.touristId)) {
      throw new RepoError("FORBIDDEN", "Bu soruyu cevaplayamazsın.");
    }
    const answer = await insertAnswer(tx, question.id, actorId, input);
    if (!answer) throw new RepoError("QUESTION_CLOSED", "Bu soruyu başka bir lokal cevapladı.");

    await completeAnswer(tx, question, local);
    tx.publish(channel.pool(question.city));
    return answer;
  });
}
