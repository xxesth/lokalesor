// Benzer cevapların otomatik özeti (ADR-039): komut metni, çıktı şeması ve denetimi. Saf kod; modeli core çağırır.
// İlke: özet YENİ bilgi üretmez. Sadece listelenen insan cevaplarını toplar, her cümle hangi cevaptan geldiğini
// gösterir. Kaynakla bağı olmayan çıktı gösterilmez (null). Arayüz bunu "Otomatik özet" diye, insan cevaplarından
// ayrı biçimde gösterir (CLAUDE.md #10).
// Çıktı JSON şemasıyla istenir: küçük yerel modeller serbest metinde kaynak numarasını yanlış yere koyuyor
// (benchmark denemesi, 2026-12-01); şema her cümlenin kaynağını yapısal olarak verir. Ayrı bir "ilgili mi" evet/hayır
// alanı küçük modelde açıkça ilgili örnekleri de "hayır"a çekti; çekinme boş listeyle ifade edilir.

export interface SummarySource {
  /** 1'den başlayan sıra; özetteki [n] buna işaret eder */
  n: number;
  question: string;
  answer: string;
}

export const SUMMARY_MAX_SOURCES = 5;
export const SUMMARY_MAX_SENTENCES = 3;

/** Modelden istenen çıktının JSON şeması. */
export const SUMMARY_SCHEMA = {
  type: "object",
  properties: {
    cumleler: {
      type: "array",
      maxItems: SUMMARY_MAX_SENTENCES,
      items: {
        type: "object",
        properties: {
          metin: { type: "string" },
          kaynaklar: { type: "array", items: { type: "integer" }, minItems: 1 },
        },
        required: ["metin", "kaynaklar"],
      },
    },
  },
  required: ["cumleler"],
} as const;

export function buildSummaryPrompt(question: string, sources: SummarySource[]): { system: string; user: string; schema: object } {
  const system = [
    "Bir şehir rehberi uygulamasında, turistin sorusuna daha önce yerel kişilerin verdiği cevapları özetliyorsun.",
    "Kurallar:",
    "1. SADECE verilen cevaplardaki bilgiyi kullan. Cevaplarda olmayan yer, fiyat, saat ya da öneri ekleme; tahmin yürütme.",
    `2. En fazla ${SUMMARY_MAX_SENTENCES} kısa cümle yaz, Türkçe ve samimi ('sen' diliyle).`,
    "3. Her cümle için bilgiyi aldığın cevapların numaralarını 'kaynaklar' alanına yaz.",
    "4. Cevaplardan en az biri turistin sorusuna yardımcı oluyorsa onları özetle. Hiçbiri soruyla ilgili değilse 'cumleler' boş liste olsun.",
  ].join("\n");
  const user = [
    `Turistin sorusu: ${question}`,
    "",
    "Yerel kişilerin daha önceki cevapları:",
    ...sources.map((s) => `${s.n}. Soru: ${s.question}\n   Cevap: ${s.answer}`),
  ].join("\n");
  return { system, user, schema: SUMMARY_SCHEMA };
}

/**
 * Model bazen kaynak numarasını cümlenin içine de yazıyor ("... ulaşabilirsin. Kaynak: 1." ya da "(kaynaklar: 1, 2)").
 * Kaynaklar zaten ayrı alanda; metindeki bu ekler gösterimde tekrar ve çirkin (elle puanlamada görüldü, 2026-12-01).
 */
const INLINE_SOURCE = /[([]?\s*kaynak(?:lar)?\s*:?\s*\d+(?:\s*(?:,|ve|-)\s*\d+)*\s*[)\]]?\.?/giu;

export interface SummarySentence {
  text: string;
  /** geçerli kaynak numaraları (1..n), sıralı */
  sources: number[];
}

export interface ParsedSummary {
  sentences: SummarySentence[];
  /** özetin dayandığı bütün kaynak numaraları */
  citations: number[];
  /** gösterim metni: her cümlenin sonunda [n] */
  text: string;
}

/**
 * Model çıktısını denetler. Gösterilmez (null): JSON bozuksa, model çekindiyse (boş liste) ya da geçerli kaynağa
 * bağlı hiçbir cümle kalmadıysa. Geçersiz kaynak numaraları atılır; kaynaksız cümle atılır.
 */
export function parseSummary(raw: string, sourceCount: number): ParsedSummary | null {
  let data: { cumleler?: unknown };
  try {
    data = JSON.parse(raw) as typeof data;
  } catch {
    return null;
  }
  if (!Array.isArray(data?.cumleler)) return null;
  const valid = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= sourceCount;
  const sentences: SummarySentence[] = [];
  for (const c of data.cumleler.slice(0, SUMMARY_MAX_SENTENCES) as { metin?: unknown; kaynaklar?: unknown }[]) {
    const text =
      typeof c?.metin === "string"
        ? c.metin.replace(/\s*\[\d+\]/g, "").replace(INLINE_SOURCE, "").replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim()
        : "";
    const sources = [...new Set(Array.isArray(c?.kaynaklar) ? c.kaynaklar.filter(valid) : [])].sort((a, b) => a - b);
    if (text && sources.length) sentences.push({ text, sources });
  }
  if (!sentences.length) return null;
  const citations = [...new Set(sentences.flatMap((s) => s.sources))].sort((a, b) => a - b);
  const text = sentences.map((s) => `${/[.!?]$/.test(s.text) ? s.text : `${s.text}.`} ${s.sources.map((n) => `[${n}]`).join("")}`).join(" ");
  return { sentences, citations, text };
}
