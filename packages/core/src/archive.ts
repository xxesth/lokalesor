import { RepoError, channel, type ArchivedAnswer, type Id, type LocalSummary, type PopularQuery, type SimilarQuery } from "@lokale/contracts";
import { answers, questions, users, type Db } from "@lokale/db";
import { DAY } from "@lokale/domain";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { CoreContext } from "./context";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toAnswer, toUser } from "./mappers";
import { withTx } from "./tx";

const usefulCount = sql<number>`(select count(*)::int from ratings r where r.answer_id = answers.id and r.useful is true)`;
const archiveFields = {
  questionId: questions.id,
  questionText: questions.text,
  topic: questions.topic,
  budget: questions.budget,
  district: questions.district,
  answer: answers,
  usefulCount,
};

export async function readLocalAnswers(db: Pick<Db, "select">, local: LocalSummary, recentArchivedOnly = false): Promise<ArchivedAnswer[]> {
  const query = db.select(archiveFields).from(answers)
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

function archivedAnswersInCity(db: Db, since: Date) {
  return db.select({ ...archiveFields, local: users, median: medianForUserSince(since) })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .innerJoin(users, eq(users.id, answers.localId));
}

type DiscoveryRow = Awaited<ReturnType<typeof archivedAnswersInCity>>[number];

function toArchivedAnswer({ answer, local, median, ...entry }: DiscoveryRow): ArchivedAnswer {
  return { ...entry, answer: toAnswer(answer), local: toLocalSummary(toUser(local), roundedMedian(median)) };
}

export async function findSimilarAnswers(ctx: CoreContext, query: SimilarQuery): Promise<ArchivedAnswer[]> {
  const { now, cfg } = await ctx.runtime.load();
  const since = new Date(now - cfg.statsWindowDays * DAY);
  // Match any normalized Turkish lexeme so paraphrases can share only part of the question.
  const search = sql`to_tsquery('simple', (select string_agg(quote_literal(term), ' | ')
    from unnest(tsvector_to_array(to_tsvector('turkish', ${query.text}))) as lexemes(term)))`;
  const rank = sql`ts_rank(${questions.searchVector}, ${search})`;
  const rows = await archivedAnswersInCity(ctx.db, since).where(and(
    eq(answers.archived, true), eq(questions.city, query.city),
    query.topic === undefined ? undefined : eq(questions.topic, query.topic),
    sql`${questions.searchVector} @@ ${search}`,
  )).orderBy(desc(rank), desc(answers.id)).limit(3);
  return rows.map(toArchivedAnswer);
}

function decodePopularCursor(cursor: string) {
  const decoded = Buffer.from(cursor, "base64url");
  const value = decoded.toString("utf8");
  const match = /^(\d+):(.+)$/u.exec(value);
  const count = Number(match?.[1]);
  if (!match || value.includes("\0") || Buffer.from(value).toString("base64url") !== cursor
    || !Number.isSafeInteger(count) || count > 2_147_483_647) {
    throw new RepoError("VALIDATION", "Sayfalama bilgisi geçersiz. Listeyi baştan aç.");
  }
  return { count, id: match[2]! };
}

export async function listPopular(ctx: CoreContext, query: PopularQuery): Promise<{ items: ArchivedAnswer[]; nextCursor: string | null }> {
  const cursor = query.cursor === undefined ? undefined : decodePopularCursor(query.cursor);
  const { now, cfg } = await ctx.runtime.load();
  const since = new Date(now - cfg.statsWindowDays * DAY);
  const pageSize = 8;
  const rows = await archivedAnswersInCity(ctx.db, since).where(and(
    eq(answers.archived, true), eq(questions.city, query.city),
    query.topic === undefined ? undefined : eq(questions.topic, query.topic),
    query.budget === undefined ? undefined : eq(questions.budget, query.budget),
    cursor ? sql`(${usefulCount}, ${answers.id}) < (${cursor.count}, ${cursor.id})` : undefined,
  )).orderBy(desc(usefulCount), desc(answers.id)).limit(pageSize + 1);

  const items = rows.slice(0, pageSize).map(toArchivedAnswer);
  const last = items.at(-1);
  const nextCursor = rows.length > pageSize && last
    ? Buffer.from(`${last.usefulCount}:${last.answer.id}`).toString("base64url")
    : null;
  return { items, nextCursor };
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
    if (!answer) throw new RepoError("NOT_FOUND", "Cevap bulunamadı.");
    if (answer.localId !== actorId) throw new RepoError("FORBIDDEN", "Bir cevabın arşiv durumunu sadece cevabı yazan kişi değiştirebilir.");
    if (answer.archived === archived) return;

    await tx.db.update(answers).set({ archived }).where(eq(answers.id, answerId));
    tx.publish(channel.question(answer.questionId));
  });
}
