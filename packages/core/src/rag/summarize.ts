// Benzer cevapların otomatik özeti (ADR-039). Kaynak: SADECE istemcinin gösterdiği arşiv cevapları (id ile gelir,
// metinleri sunucu okur; istemcinin yolladığı metne güvenilmez). Komut ve çıktı denetimi domain'de (summary.ts).
// Model yavaş ya da kapalıysa null döner: arayüz özeti göstermez, liste yine görünür.
// Önbellek (Redis, 24 sa): anahtar model + soru + kaynak id'leri + kaynak metinlerinin özeti; cevap düzenlenince eski
// özet kullanılmaz. Çekinme (null) de saklanır; geçici hata (zaman aşımı, meşgul) saklanmaz.
import { createHash } from "node:crypto";
import type { Id } from "@lokale/contracts";
import { answers, questions } from "@lokale/db";
import { SUMMARY_MAX_SOURCES, buildSummaryPrompt, parseSummary, type SummarySource } from "@lokale/domain";
import { and, eq, inArray } from "drizzle-orm";
import type { CoreContext } from "../context";
import type { Redis } from "ioredis";
import { normalizeQuery } from "./cache";
import type { TextGenerator } from "./providers";

const SUMMARY_TTL_SEC = 24 * 60 * 60;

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
  cache: Redis | null = null,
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
  const key = `sum:${generator.model}:${createHash("sha256")
    .update(JSON.stringify([normalizeQuery(input.question), ordered.map((r) => [r.id, r.question, r.answer])]))
    .digest("hex")}`;
  if (cache) {
    try {
      const hit = await cache.get(key);
      if (hit !== null) return JSON.parse(hit) as GeneratedSummary | null;
    } catch {
      // önbellek okunamadı: üretmeye devam
    }
  }

  let raw: string;
  try {
    raw = await generator.generate(buildSummaryPrompt(input.question, sources));
  } catch (err) {
    ctx.log.warn({ err }, "özet üretilemedi; gösterilmeyecek");
    return null; // geçici: önbelleğe yazılmaz
  }
  const parsed = parseSummary(raw, sources.length);
  const idOf = (n: number) => ordered[n - 1]!.id;
  const result: GeneratedSummary | null = parsed && {
    text: parsed.text,
    sentences: parsed.sentences.map((x) => ({ text: x.text, sources: x.sources.map(idOf) })),
    sources: parsed.citations.map(idOf),
    model: generator.model,
  };
  await cache?.set(key, JSON.stringify(result), "EX", SUMMARY_TTL_SEC).catch(() => {});
  return result;
}
