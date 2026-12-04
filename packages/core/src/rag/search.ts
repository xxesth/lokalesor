// Arşivde benzer soru arama (ADR-039). Üç strateji, benchmark (bench/rag) hepsini ölçer:
// - fulltext: Postgres Türkçe tam metin (kelime eşleşmesi)
// - vector:   embedding + pgvector kosinüs benzerliği (anlam eşleşmesi)
// - hybrid:   ikisinin sıralaması Reciprocal Rank Fusion ile birleşir (Cormack vd. 2009)
// Vektör yolu çalışmazsa (Ollama kapalı, model yok) hibrit tam metne düşer: arama hiç durmaz (ADR-037 ile aynı ilke).
import type { Id, SimilarQuery } from "@lokale/contracts";
import { answerEmbeddings, answers, questions } from "@lokale/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { CoreContext } from "../context";
import type { EmbeddingProvider } from "./providers";

export type SearchStrategy = "fulltext" | "vector" | "hybrid";

export interface SearchHit {
  answerId: Id;
  /** sıralama puanı (stratejiye göre ölçeği farklı) */
  score: number;
  /** kosinüs benzerliği 0-1; vektör yolu kullanılamadıysa null */
  similarity: number | null;
}

export interface SearchOptions {
  strategy: SearchStrategy;
  embeddings?: EmbeddingProvider;
  limit: number;
  /** her yoldan alınacak aday sayısı (hibritte birleşmeden önce) */
  candidates?: number;
  /** bu benzerliğin altındakiler atılır (vektör yolu varsa) */
  minSimilarity?: number;
}

export interface SearchResult {
  hits: SearchHit[];
  /** gerçekte kullanılan strateji (vektör yolu düştüyse fulltext) */
  used: SearchStrategy;
}

/** RRF sabiti: literatürdeki yaygın değer. */
const RRF_K = 60;

const baseFilter = (q: SimilarQuery) =>
  and(eq(answers.archived, true), eq(questions.city, q.city), q.topic === undefined ? undefined : eq(questions.topic, q.topic));

export async function fulltextSearch(ctx: CoreContext, q: SimilarQuery, k: number): Promise<SearchHit[]> {
  // Sorgudaki her Türkçe kökten biri eşleşse yeter (başka kelimelerle sorulan soru da bulunsun).
  const search = sql`to_tsquery('simple', (select string_agg(quote_literal(term), ' | ')
    from unnest(tsvector_to_array(to_tsvector('turkish', ${q.text}))) as lexemes(term)))`;
  const rank = sql<number>`ts_rank(${questions.searchVector}, ${search})`;
  const rows = await ctx.db
    .select({ answerId: answers.id, rank })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .where(and(baseFilter(q), sql`${questions.searchVector} @@ ${search}`))
    .orderBy(sql`${rank} desc`, answers.id)
    .limit(k);
  return rows.map((r) => ({ answerId: r.answerId, score: Number(r.rank), similarity: null }));
}

const asVector = (v: number[]) => sql.raw(`'[${v.join(",")}]'::vector(${v.length})`);
const castEmbedding = (dims: number) => sql.raw(`"answer_embeddings"."embedding"::vector(${dims})`);

/**
 * pgvector HNSW araması. Sıralama SADECE mesafeye göre: ikinci bir sıralama anahtarı index'in kullanılmasını engeller.
 * Şehir ve "arşivde" filtresi index taramasından sonra uygulanır; `hnsw.iterative_scan = strict_order` (pgvector 0.8)
 * filtre yüzünden k'dan az sonuç dönmesini önler: yeterli sonuç bulunana kadar taramayı sürdürür.
 */
export async function vectorSearch(ctx: CoreContext, q: SimilarQuery, model: string, qv: number[], k: number, onlyIds?: Id[]): Promise<SearchHit[]> {
  const distance = sql<number>`${castEmbedding(qv.length)} <=> ${asVector(qv)}`;
  const rows = await ctx.db.transaction(async (tx) => {
    await tx.execute(sql`set local hnsw.iterative_scan = strict_order`);
    return tx
      .select({ answerId: answers.id, distance })
      .from(answerEmbeddings)
      .innerJoin(answers, eq(answers.id, answerEmbeddings.answerId))
      .innerJoin(questions, eq(questions.id, answers.questionId))
      .where(and(eq(answerEmbeddings.model, model), baseFilter(q), onlyIds ? inArray(answers.id, onlyIds) : undefined))
      .orderBy(distance)
      .limit(k);
  });
  return rows.map((r) => ({ answerId: r.answerId, score: 1 - Number(r.distance), similarity: 1 - Number(r.distance) }));
}

export async function searchArchive(ctx: CoreContext, q: SimilarQuery, opts: SearchOptions): Promise<SearchResult> {
  const k = opts.candidates ?? 20;
  const cut = (hits: SearchHit[]) =>
    hits.filter((h) => opts.minSimilarity === undefined || h.similarity === null || h.similarity >= opts.minSimilarity).slice(0, opts.limit);

  if (opts.strategy === "fulltext" || !opts.embeddings) {
    return { hits: (await fulltextSearch(ctx, q, k)).slice(0, opts.limit), used: "fulltext" };
  }

  let qv: number[];
  try {
    [qv] = (await opts.embeddings.embed([q.text])) as [number[]];
  } catch (err) {
    ctx.log.warn({ err }, "embedding alınamadı; arama tam metne düştü");
    return { hits: (await fulltextSearch(ctx, q, k)).slice(0, opts.limit), used: "fulltext" };
  }

  if (opts.strategy === "vector") {
    return { hits: cut(await vectorSearch(ctx, q, opts.embeddings.model, qv, k)), used: "vector" };
  }

  // hybrid: iki sıralamayı RRF ile birleştir; sadece tam metinde çıkanların benzerliğini de hesapla (eşik için)
  const [text, vec] = await Promise.all([fulltextSearch(ctx, q, k), vectorSearch(ctx, q, opts.embeddings.model, qv, k)]);
  const sim = new Map(vec.map((h) => [h.answerId, h.similarity]));
  const missing = text.map((h) => h.answerId).filter((id) => !sim.has(id));
  if (missing.length) {
    for (const h of await vectorSearch(ctx, q, opts.embeddings.model, qv, missing.length, missing)) sim.set(h.answerId, h.similarity);
  }
  const fused = new Map<Id, number>();
  for (const list of [text, vec]) list.forEach((h, i) => fused.set(h.answerId, (fused.get(h.answerId) ?? 0) + 1 / (RRF_K + i + 1)));
  const hits = [...fused]
    .map(([answerId, score]) => ({ answerId, score, similarity: sim.get(answerId) ?? null }))
    .sort((a, b) => b.score - a.score || a.answerId.localeCompare(b.answerId));
  return { hits: cut(hits), used: "hybrid" };
}
