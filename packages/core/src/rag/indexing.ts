// Arşivdeki soruları vektöre çevirip saklar (ADR-039). worker döngüde çağırır; istek yolunda model beklenmez.
// Sadece arşivdeki (archived = true) cevaplar indekslenir. Metin değişince (cevap düzenleme) özet değişir, yeniden hesaplanır.
import { createHash } from "node:crypto";
import { answerEmbeddings, answers, questions } from "@lokale/db";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import type { CoreContext } from "../context";
import type { EmbeddingProvider } from "./providers";

/**
 * Vektöre çevrilen metin. Benchmark (bench/rag) iki seçeneği karşılaştırır; ürün sonuca göre birini kullanır.
 * - "question": sadece soru metni (yeni soru ile eski soru eşleşir)
 * - "question+answer": soru + cevap (cevaptaki kelimeler de eşleşmeye katılır)
 */
export type EmbedSource = "question" | "question+answer";

const contentSql = (source: EmbedSource) =>
  source === "question" ? sql<string>`${questions.text}` : sql<string>`${questions.text} || E'\\n' || ${answers.text}`;

export const contentOf = (source: EmbedSource, questionText: string, answerText: string) =>
  source === "question" ? questionText : `${questionText}\n${answerText}`;

/** Postgres md5(text) ile aynı sonucu verir (UTF-8). */
export const contentHash = (text: string) => createHash("md5").update(text, "utf8").digest("hex");

/** Eksik ya da eskimiş vektörleri bir parti hâlinde hesaplar; işlenen sayısını döner. */
export async function indexPendingEmbeddings(
  ctx: CoreContext,
  embedder: EmbeddingProvider,
  opts: { batchSize?: number; source?: EmbedSource } = {},
): Promise<number> {
  const source = opts.source ?? "question";
  const content = contentSql(source);
  const pending = await ctx.db
    .select({ answerId: answers.id, question: questions.text, answer: answers.text })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .leftJoin(answerEmbeddings, and(eq(answerEmbeddings.answerId, answers.id), eq(answerEmbeddings.model, embedder.model)))
    .where(and(eq(answers.archived, true), or(isNull(answerEmbeddings.answerId), sql`${answerEmbeddings.contentHash} <> md5(${content})`)))
    .limit(opts.batchSize ?? 32);
  if (!pending.length) return 0;

  const texts = pending.map((p) => contentOf(source, p.question, p.answer));
  const vectors = await embedder.embed(texts);
  await ctx.db
    .insert(answerEmbeddings)
    .values(pending.map((p, i) => ({ answerId: p.answerId, model: embedder.model, contentHash: contentHash(texts[i]!), embedding: vectors[i]! })))
    .onConflictDoUpdate({
      target: [answerEmbeddings.answerId, answerEmbeddings.model],
      set: { contentHash: sql`excluded.content_hash`, embedding: sql`excluded.embedding`, createdAt: sql`now()` },
    });
  return pending.length;
}

/**
 * Aynı model, farklı kaynak metin: vektörler veritabanında ayrı anahtarla durur. Ürün iki indeks kullanır (ADR-039):
 * "question" yinelenen soru uyarısı için, "question+answer" benzer cevaplar listesi için.
 */
export function keyedEmbedder(embedder: EmbeddingProvider, source: EmbedSource): EmbeddingProvider {
  return source === "question" ? embedder : { model: `${embedder.model}#qa`, embed: (t) => embedder.embed(t) };
}

/** worker döngüsü: iki indeksi de günceller; işlenen toplamı döner. */
export async function indexArchive(ctx: CoreContext, embedder: EmbeddingProvider, batchSize = 32): Promise<number> {
  let total = 0;
  for (const source of ["question", "question+answer"] as const) {
    total += await indexPendingEmbeddings(ctx, keyedEmbedder(embedder, source), { batchSize, source });
  }
  return total;
}
