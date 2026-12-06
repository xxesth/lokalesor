import { RepoError, channel, type AskQuestionInput, type Id, type ListPage, type MyQuestionsQuery, type QuestionSummary, type QuestionThread, type ThreadItem, type TouristStatsResponse } from "@lokale/contracts";
import { answers, assignments, questions, ratings, systemMessages, users, type Db } from "@lokale/db";
import { DAY } from "@lokale/domain";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { usefulCount } from "./answer-like-count";
import { likedByViewer } from "./answer-likes";
import { assignNext } from "./assignments";
import type { CoreContext, Runtime } from "./context";
import { newId } from "./ids";
import { cursorDate, descendingPageOrder, makePage, pastCursor, readPageQuery } from "./list-page";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { trackBadgeProgress } from "./local-progress";
import { toAnswer, toAssignment, toQuestion, toRating, toSystemMessage, toUser } from "./mappers";
import { withTx } from "./tx";
import { canReadQuestion } from "./question-access";

async function readSummaries(
  db: Pick<Db, "select">,
  actorId: Id,
  runtime: Pick<Runtime, "now" | "cfg">,
  questionId?: Id,
  page?: MyQuestionsQuery,
): Promise<ListPage<QuestionSummary>> {
  const since = new Date(runtime.now - runtime.cfg.statsWindowDays * DAY);
  const { cursor, limit } = readPageQuery(page);
  const status = page?.status;
  const query = db
    .select({ question: questions, assignment: assignments, local: users, median: medianForUserSince(since), cursorDate: cursorDate(questions.createdAt) })
    .from(questions)
    .leftJoin(assignments, and(
      eq(assignments.id, questions.currentAssignmentId),
      eq(assignments.questionId, questions.id),
      eq(assignments.status, "pending"),
    ))
    .leftJoin(users, eq(users.id, assignments.localId))
    .where(and(
      eq(questions.touristId, actorId), questionId === undefined ? undefined : eq(questions.id, questionId),
      status === "waiting" ? ne(questions.status, "answered") : status ? eq(questions.status, status) : undefined,
      pastCursor(questions.createdAt, questions.id, cursor),
    ))
    .orderBy(...descendingPageOrder(questions.createdAt, questions.id));
  const rows = await (limit === undefined ? query : query.limit(limit + 1));

  return makePage(rows, limit, ({ question }) => question.id, ({ question, assignment, local, median }) => ({
    question: toQuestion(question),
    currentAssignment: assignment && local
      ? { ...toAssignment(assignment), local: toLocalSummary(toUser(local), roundedMedian(median)) }
      : null,
  }));
}

export function askQuestion(ctx: CoreContext, actorId: Id, input: AskQuestionInput): Promise<QuestionSummary> {
  return withTx(ctx, async (tx) => {
    const id = newId();
    const badges = await trackBadgeProgress(tx, actorId, id);
    await tx.db.insert(questions).values({
      id,
      touristId: actorId,
      city: input.city,
      district: input.district,
      text: input.text,
      topic: input.topic,
      budget: input.budget,
      createdAt: new Date(tx.now),
    });
    await badges();
    await assignNext(tx, id, null);
    tx.publish(channel.notifications(actorId));

    const { items: [summary] } = await readSummaries(tx.db, actorId, tx, id);
    if (!summary) throw new Error("The newly created question could not be read.");
    return summary;
  });
}

export async function listMyQuestions(ctx: CoreContext, actorId: Id): Promise<QuestionSummary[]> {
  return (await readSummaries(ctx.db, actorId, await ctx.runtime.load())).items;
}

export async function pageMyQuestions(ctx: CoreContext, actorId: Id, page: MyQuestionsQuery): Promise<ListPage<QuestionSummary>> {
  return readSummaries(ctx.db, actorId, await ctx.runtime.load(), undefined, page);
}

export async function getMyQuestionStats(ctx: CoreContext, actorId: Id): Promise<TouristStatsResponse> {
  const cities = await ctx.db.select({
    city: questions.city,
    asked: sql<number>`count(*)::int`,
    answered: sql<number>`(count(*) filter (where ${questions.status} = 'answered'))::int`,
  }).from(questions).where(eq(questions.touristId, actorId))
    .groupBy(questions.city).orderBy(sql`max(${questions.createdAt}) desc`, asc(questions.city));
  const asked = cities.reduce((total, city) => total + city.asked, 0);
  const answered = cities.reduce((total, city) => total + city.answered, 0);
  return { asked, answered, waiting: asked - answered, cities: cities.map(({ city }) => city) };
}

export function getQuestionThread(ctx: CoreContext, actorId: Id, questionId: Id): Promise<QuestionThread> {
  return withTx(ctx, async (tx) => {
    const [row] = await tx.db.select({
      question: questions, name: users.name, color: users.color, canView: sql<boolean>`${canReadQuestion(tx.db, actorId)}`,
    }).from(questions).innerJoin(users, eq(users.id, questions.touristId)).where(eq(questions.id, questionId));
    if (!row) throw new RepoError("NOT_FOUND", "Soru bulunamadı.");
    if (!row.canView) throw new RepoError("FORBIDDEN", "Bu soruyu göremezsin.");

    const since = new Date(tx.now - tx.cfg.statsWindowDays * DAY);
    const history = await tx.db.select({ assignment: assignments, local: users, median: medianForUserSince(since) })
      .from(assignments).innerJoin(users, eq(users.id, assignments.localId))
      .where(eq(assignments.questionId, questionId)).orderBy(asc(assignments.attempt));
    const messages = await tx.db.select().from(systemMessages).where(eq(systemMessages.questionId, questionId))
      .orderBy(asc(systemMessages.createdAt), asc(systemMessages.id));
    const [resolved] = await tx.db.select({
      answer: answers, local: users, median: medianForUserSince(since), rating: ratings, usefulCount, likedByMe: likedByViewer(actorId),
    }).from(answers).innerJoin(users, eq(users.id, answers.localId))
      .leftJoin(ratings, and(eq(ratings.answerId, answers.id), eq(ratings.touristId, actorId)))
      .where(eq(answers.questionId, questionId));

    const attempts = history.map(({ assignment, local, median }) => ({
      ...toAssignment(assignment), local: toLocalSummary(toUser(local), roundedMedian(median)),
    }));
    const items: ThreadItem[] = messages.map((message) => ({ type: "system", message: toSystemMessage(message) }));
    if (resolved) {
      items.push({
        type: "answer", answer: toAnswer(resolved.answer),
        usefulCount: resolved.usefulCount, likedByMe: resolved.likedByMe,
        local: toLocalSummary(toUser(resolved.local), roundedMedian(resolved.median)),
      });
    }
    const timeOf = (item: ThreadItem) => item.type === "system" ? item.message.createdAt : item.answer.createdAt;
    items.sort((a, b) => timeOf(a) - timeOf(b));
    return {
      question: toQuestion(row.question),
      asker: { name: row.name, color: row.color },
      items,
      assignments: attempts,
      currentAssignment: attempts.find((attempt) => attempt.id === row.question.currentAssignmentId && attempt.status === "pending") ?? null,
      myRating: resolved?.rating ? toRating(resolved.rating) : null,
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
