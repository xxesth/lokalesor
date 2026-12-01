// Ürünün benzer cevap araması (ADR-039): sorgu bir kez vektöre çevrilir, iki indekste aranır.
// - liste: soru + cevap vektörü, benzerlik >= cfg.rag.listMinSimilarity, en çok cfg.rag.listLimit
// - yinelenen: soru vektörü, en yakın kayıt >= cfg.rag.duplicateMinSimilarity ise "bu soru daha önce soruldu"
// Vektör yolu yoksa ya da hata verirse tam metne düşer (yinelenen uyarısı o zaman verilmez).
import type { Id, SimilarQuery } from "@lokale/contracts";
import type { CoreContext } from "../context";
import { keyedEmbedder } from "./indexing";
import type { EmbeddingProvider } from "./providers";
import { fulltextSearch, vectorSearch } from "./search";

export interface SimilarMatches {
  list: { answerId: Id; similarity: number | null }[];
  duplicate: { answerId: Id; similarity: number } | null;
  used: "vector" | "fulltext";
}

export async function findSimilarMatches(ctx: CoreContext, embeddings: EmbeddingProvider | undefined, q: SimilarQuery): Promise<SimilarMatches> {
  const { cfg } = await ctx.runtime.load();
  const fallback = async (): Promise<SimilarMatches> => ({
    list: (await fulltextSearch(ctx, q, cfg.rag.listLimit)).map((h) => ({ answerId: h.answerId, similarity: null })),
    duplicate: null,
    used: "fulltext",
  });
  if (!embeddings || !q.text.trim()) return fallback();

  let qv: number[];
  try {
    [qv] = (await embeddings.embed([q.text])) as [number[]];
  } catch (err) {
    ctx.log.warn({ err }, "embedding alınamadı; benzer cevaplar tam metne düştü");
    return fallback();
  }
  const [list, top] = await Promise.all([
    vectorSearch(ctx, q, keyedEmbedder(embeddings, "question+answer").model, qv, cfg.rag.listLimit),
    vectorSearch(ctx, q, keyedEmbedder(embeddings, "question").model, qv, 1),
  ]);
  const best = top[0];
  return {
    list: list.filter((h) => (h.similarity ?? 0) >= cfg.rag.listMinSimilarity).map((h) => ({ answerId: h.answerId, similarity: h.similarity })),
    duplicate: best && (best.similarity ?? 0) >= cfg.rag.duplicateMinSimilarity ? { answerId: best.answerId, similarity: best.similarity! } : null,
    used: "vector",
  };
}
