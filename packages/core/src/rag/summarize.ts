// Benzer cevapların otomatik özeti (ADR-039). Kaynak: SADECE istemcinin gösterdiği arşiv cevapları (id ile gelir,
// metinleri sunucu okur; istemcinin yolladığı metne güvenilmez). Komut ve çıktı denetimi domain'de (summary.ts).
// Model yavaş ya da kapalıysa null döner: arayüz özeti göstermez, liste yine görünür.
import type { Id } from "@lokale/contracts";
import { answers, questions } from "@lokale/db";
import { SUMMARY_MAX_SOURCES, buildSummaryPrompt, parseSummary, type SummarySource } from "@lokale/domain";
import { and, eq, inArray } from "drizzle-orm";
import type { CoreContext } from "../context";
import type { TextGenerator } from "./providers";

export interface GeneratedSummary {
  /** gösterim metni (cümle sonlarında [n]) */
  text: string;
  /** cümle cümle, her cümlenin dayandığı cevap id'leri (arayüz kaynağa bağlantı verir) */
  sentences: { text: string; sources: Id[] }[];
  /** özetin dayandığı bütün cevapların id'leri */
  sources: Id[];
  model: string;
}

export async function summarizeAnswers(
  ctx: CoreContext,
  generator: TextGenerator | undefined,
  input: { question: string; answerIds: Id[] },
): Promise<GeneratedSummary | null> {
  const ids = [...new Set(input.answerIds)].slice(0, SUMMARY_MAX_SOURCES);
  if (!generator || !ids.length || !input.question.trim()) return null;

  const rows = await ctx.db
    .select({ id: answers.id, question: questions.text, answer: answers.text })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .where(and(inArray(answers.id, ids), eq(answers.archived, true)));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = ids.map((id) => byId.get(id)).filter((r) => r !== undefined);
  if (!ordered.length) return null;

  const sources: SummarySource[] = ordered.map((r, i) => ({ n: i + 1, question: r.question, answer: r.answer }));
  let raw: string;
  try {
    raw = await generator.generate(buildSummaryPrompt(input.question, sources));
  } catch (err) {
    ctx.log.warn({ err }, "özet üretilemedi; gösterilmeyecek");
    return null;
  }
  const parsed = parseSummary(raw, sources.length);
  if (!parsed) return null;
  const idOf = (n: number) => ordered[n - 1]!.id;
  return {
    text: parsed.text,
    sentences: parsed.sentences.map((x) => ({ text: x.text, sources: x.sources.map(idOf) })),
    sources: parsed.citations.map(idOf),
    model: generator.model,
  };
}
