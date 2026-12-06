import { RepoError, type ArchivedAnswer, type Id, type ListPage, type ListPageQuery, type LocalSummary, type PopularQuery, type SimilarAnswer, type SimilarAnswers, type SimilarQuery } from "@lokale/contracts";
import { answers, questions, users, type Db } from "@lokale/db";
import { DAY, DEMO_HISTORY_TOURIST_ID } from "@lokale/domain";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { usefulCount } from "./answer-like-count";
import { likedByViewer } from "./answer-likes";
import type { CoreContext } from "./context";
import { cursorDate, descendingPageOrder, makePage, pastCursor, readPageQuery } from "./list-page";
import { findSimilarMatches } from "./rag/similar";
import type { RagProviders } from "./rag/providers";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toAnswer, toUser } from "./mappers";
import { withTx } from "./tx";

const archiveQuestionFields = {
  questionId: questions.id,
  questionText: questions.text,
  topic: questions.topic,
  budget: questions.budget,
  district: questions.district,
  usefulCount,
};

async function readLocalAnswerPage(db: Pick<Db, "select">, local: LocalSummary, recentArchivedOnly: boolean, page?: ListPageQuery, viewerId?: Id): Promise<ListPage<ArchivedAnswer>> {
  const { cursor, limit } = readPageQuery(page);
  const query = db.select({ entry: archiveQuestionFields, answer: answers, likedByMe: likedByViewer(viewerId), cursorDate: cursorDate(answers.createdAt) }).from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .where(and(eq(answers.localId, local.id),
      recentArchivedOnly ? eq(answers.archived, true) : ne(questions.touristId, DEMO_HISTORY_TOURIST_ID),
      pastCursor(answers.createdAt, answers.id, cursor),
    ))
    .orderBy(...descendingPageOrder(answers.createdAt, answers.id));

  const rows = await (recentArchivedOnly ? query.limit(3) : limit === undefined ? query : query.limit(limit + 1));
  return makePage(rows, limit, ({ answer }) => answer.id, ({ answer, entry, likedByMe }) => ({
    ...entry,
    likedByMe,
    answer: toAnswer(answer),
    local,
  }));
}

export async function readLocalAnswers(db: Pick<Db, "select">, local: LocalSummary, viewerId?: Id) {
  return (await readLocalAnswerPage(db, local, true, undefined, viewerId)).items;
}

function archivedAnswersInCity(db: Db, since: Date, viewerId?: Id) {
  return db.select({ ...archiveQuestionFields, answer: answers, local: users, median: medianForUserSince(since), likedByMe: likedByViewer(viewerId) })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .innerJoin(users, eq(users.id, answers.localId));
}

type DiscoveryRow = Awaited<ReturnType<typeof archivedAnswersInCity>>[number];

function toArchivedAnswer({ answer, local, median, ...entry }: DiscoveryRow): ArchivedAnswer {
  return { ...entry, answer: toAnswer(answer), local: toLocalSummary(toUser(local), roundedMedian(median)) };
}

/**
 * Soru yazılırken benzer cevaplar ve "bu soru daha önce soruldu" (ADR-039). Anlamsal arama (embedding varsa),
 * yoksa ya da çalışmazsa tam metin. Sıra ve eşikler core/rag/similar.ts'te; burada kayıtlar doldurulur.
 */
export async function findSimilarAnswers(ctx: CoreContext, rag: RagProviders, query: SimilarQuery, viewerId?: Id): Promise<SimilarAnswers> {
  const matches = await findSimilarMatches(ctx, rag.embeddings, query);
  const ids = [...new Set([...matches.list.map((m) => m.answerId), ...(matches.duplicate ? [matches.duplicate.answerId] : [])])];
  if (!ids.length) return { items: [], duplicate: null };
  const { now, cfg } = await ctx.runtime.load();
  const rows = await archivedAnswersInCity(ctx.db, new Date(now - cfg.statsWindowDays * DAY), viewerId)
    .where(and(eq(answers.archived, true), inArray(answers.id, ids)));
  const byId = new Map(rows.map((r) => [r.answer.id, toArchivedAnswer(r)]));
  const hydrate = (m: { answerId: string; similarity: number | null }): SimilarAnswer | null => {
    const a = byId.get(m.answerId);
    return a ? { ...a, similarity: m.similarity } : null;
  };
  return {
    items: matches.list.map(hydrate).filter((x): x is SimilarAnswer => x !== null),
    duplicate: matches.duplicate ? hydrate(matches.duplicate) : null,
  };
}

function decodePopularCursor(cursor: string) {
  const value = Buffer.from(cursor, "base64url").toString("utf8");
  const match = /^(\d+):(.+)$/u.exec(value);
  const count = Number(match?.[1]);
  if (!match || value.includes("\0") || Buffer.from(value).toString("base64url") !== cursor
    || !Number.isSafeInteger(count) || count > 2_147_483_647) {
    throw new RepoError("VALIDATION", "Sayfalama bilgisi geçersiz. Listeyi baştan aç.");
  }
  return { count, id: match[2]! };
}

export async function listPopular(ctx: CoreContext, query: PopularQuery, viewerId?: Id): Promise<{ items: ArchivedAnswer[]; nextCursor: string | null }> {
  const cursor = query.cursor === undefined ? undefined : decodePopularCursor(query.cursor);
  const { now, cfg } = await ctx.runtime.load();
  const since = new Date(now - cfg.statsWindowDays * DAY);
  const pageSize = 8;
  const rows = await archivedAnswersInCity(ctx.db, since, viewerId).where(and(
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

function readMyArchive(ctx: CoreContext, actorId: Id, page?: ListPageQuery): Promise<ListPage<ArchivedAnswer>> {
  return withTx(ctx, async (tx) => {
    const since = new Date(tx.now - tx.cfg.statsWindowDays * DAY);
    const [row] = await tx.db.select({ user: users, median: medianForUserSince(since) })
      .from(users).where(eq(users.id, actorId));
    if (!row) return { items: [], nextCursor: null };
    return readLocalAnswerPage(tx.db, toLocalSummary(toUser(row.user), roundedMedian(row.median)), false, page);
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function listMyArchive(ctx: CoreContext, actorId: Id): Promise<ArchivedAnswer[]> {
  return (await readMyArchive(ctx, actorId)).items;
}

export function pageMyArchive(ctx: CoreContext, actorId: Id, page: ListPageQuery): Promise<ListPage<ArchivedAnswer>> {
  return readMyArchive(ctx, actorId, page);
}
