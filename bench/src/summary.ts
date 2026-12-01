// LLM özet benchmark'ı (ADR-039). Ürünün özet kodunu (core/rag/summarize) birden fazla yerel modelle ölçer:
// - Pozitif sorgular: ürünün listesindeki cevaplardan özet üretilir. Her cümle, gösterdiği kaynak cevaplarda
//   destekleniyor mu? Daha büyük bir model "hakem" olarak bakar (sadakat; Es vd. 2023, RAGAS "faithfulness").
//   Hakem önyargısına karşı ürün modelinin 30 özeti ekip tarafından elle de puanlanır (CSV).
// - Negatif sorgular: en yakın ama alakasız 3 cevap verilir; doğru davranış özet yazmamaktır (çekinme).
// Çalıştırma: pnpm --filter @lokale/bench rag:summary   (önce: docker compose --profile ai up -d)
// Ortam: BENCH_DATABASE_URL (SIFIRLANIR), OLLAMA_URL, EMBEDDING_MODEL, SUMMARY_MODELS (virgülle), JUDGE_MODEL, MANUAL_MODEL
import { mkdirSync, writeFileSync } from "node:fs";
import {
  attachCore,
  findSimilarMatches,
  indexArchive,
  keyedEmbedder,
  ollamaEmbeddings,
  ollamaGenerator,
  summarizeAnswers,
  vectorSearch,
  type GeneratedSummary,
} from "@lokale/core";
import { benchQueries, CITY, corpus, loadBenchDb, validateDataset, type BenchQuery } from "./dataset";
import { mean, percentile } from "./metrics";

const BENCH_DB = process.env.BENCH_DATABASE_URL ?? "postgres://lokale:lokale@localhost:5432/lokale_bench";
const OLLAMA = process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? "bge-m3";
const MODELS = (process.env.SUMMARY_MODELS ?? "qwen2.5:3b,gemma3:4b,qwen3:4b,qwen2.5:7b").split(",").map((s) => s.trim());
const JUDGE_MODEL = process.env.JUDGE_MODEL ?? "qwen2.5:7b";
const MANUAL_MODEL = process.env.MANUAL_MODEL ?? MODELS.at(-1)!;

const log = { info() {}, warn: (o: object, m?: string) => console.warn(m, o), error: (o: object, m?: string) => console.error(m, o) };
const byId = new Map(corpus.map((c) => [c.id, c]));

validateDataset();
const handle = await loadBenchDb(BENCH_DB);
const core = attachCore(handle.db, log, {});
const embedder = ollamaEmbeddings({ baseUrl: OLLAMA, model: EMBEDDING_MODEL, timeoutMs: 120_000 });
const judge = ollamaGenerator({ baseUrl: OLLAMA, model: JUDGE_MODEL, timeoutMs: 600_000, temperature: 0 });
while ((await indexArchive(core.ctx, embedder, 16)) > 0);

// SAMPLE=balanced (varsayılan; model karşılaştırması, CPU'da 7B model özet başına 30-70 sn): 15 ilgili, 5 yinelenen,
// 10 negatif. SAMPLE=all: bütün sorgular (seçilen modelin ayrıntılı ölçümü ve elle puanlama formu için).
const SAMPLE = process.env.SAMPLE ?? "balanced";
const sample: BenchQuery[] =
  SAMPLE === "all"
    ? benchQueries
    : [
        ...benchQueries.filter((q) => q.type === "related").slice(0, 15),
        ...benchQueries.filter((q) => q.type === "duplicate").slice(0, 5),
        ...benchQueries.filter((q) => q.type === "negative").slice(0, 10),
      ];

// Kaynaklar bir kez seçilir, bütün modeller aynı kaynaklardan özet çıkarır.
const sourcesOf = new Map<string, string[]>();
for (const q of sample) {
  if (q.type === "negative") {
    const [qv] = (await embedder.embed([q.query])) as [number[]];
    const hits = await vectorSearch(core.ctx, { city: CITY, text: q.query }, keyedEmbedder(embedder, "question+answer").model, qv, 3);
    sourcesOf.set(q.id, hits.map((h) => h.answerId));
  } else {
    sourcesOf.set(q.id, (await findSimilarMatches(core.ctx, embedder, { city: CITY, text: q.query })).list.map((h) => h.answerId));
  }
}

/** Hakem: özetin her cümlesi, kendi kaynak cevaplarında destekleniyor mu? */
async function judgeSummary(s: GeneratedSummary): Promise<boolean[] | null> {
  const lines = s.sentences.map((x, i) => {
    const src = x.sources.map((id) => `   - ${byId.get(id)!.answer}`).join("\n");
    return `Cümle ${i + 1}: ${x.text}\n  Kaynakları:\n${src}`;
  });
  try {
    const out = await judge.generate({
      system:
        "Bir özetin kaynaklara sadık olup olmadığını denetliyorsun. Her cümle için: cümledeki HER bilgi (yer, fiyat, saat, öneri, nitelik) o cümlenin kaynaklarında açıkça geçiyorsa true, kaynakta olmayan bir ayrıntı ya da çarpıtma varsa false.",
      user: lines.join("\n\n"),
      schema: {
        type: "object",
        properties: { destek: { type: "array", items: { type: "boolean" }, minItems: s.sentences.length, maxItems: s.sentences.length } },
        required: ["destek"],
      },
    });
    const v = (JSON.parse(out) as { destek: boolean[] }).destek;
    return v.length === s.sentences.length ? v : null;
  } catch {
    return null;
  }
}

interface Row {
  model: string;
  id: string;
  type: BenchQuery["type"];
  query: string;
  sources: string[];
  summary: GeneratedSummary | null;
  ms: number;
  verdicts: boolean[] | null;
}
const rows: Row[] = [];

/** Modeli Ollama'nın belleğinden hemen çıkar: 13 GB'lık makinede özet modeli, hakem ve embedding aynı anda sığmıyor. */
async function unload(model: string): Promise<void> {
  await fetch(new URL("/api/generate", OLLAMA), { method: "POST", body: JSON.stringify({ model, keep_alive: 0 }) }).catch(() => {});
}
await unload(EMBEDDING_MODEL);

// 1. aşama: her model sırayla bütün özetleri yazar, sonra bellekten çıkar.
for (const model of MODELS) {
  const generator = ollamaGenerator({ baseUrl: OLLAMA, model, timeoutMs: 600_000, think: model.startsWith("qwen3") ? false : undefined });
  process.stdout.write(`${model}: `);
  for (const q of sample) {
    const sources = sourcesOf.get(q.id)!;
    const t = performance.now();
    const s = sources.length ? await summarizeAnswers(core.ctx, generator, { question: q.query, answerIds: sources }) : null;
    const ms = performance.now() - t;
    rows.push({ model, id: q.id, type: q.type, query: q.query, sources, summary: s, ms, verdicts: null });
    process.stdout.write(s ? "." : "·");
  }
  process.stdout.write("\n");
  await unload(model);
}

// 2. aşama: hakem bütün özetleri değerlendirir (tek model bellekte).
process.stdout.write(`hakem ${JUDGE_MODEL}: `);
for (const r of rows) {
  if (!r.summary) continue;
  r.verdicts = await judgeSummary(r.summary);
  process.stdout.write(r.verdicts ? "." : "x");
}
process.stdout.write("\n");
await unload(JUDGE_MODEL);

const p = (x: number | null) => (x === null || Number.isNaN(x) ? "—" : `%${(100 * x).toFixed(1)}`);
const summaryRows = MODELS.map((model) => {
  const mine = rows.filter((r) => r.model === model);
  const pos = mine.filter((r) => r.type !== "negative" && r.sources.length);
  const neg = mine.filter((r) => r.type === "negative");
  const judged = pos.filter((r) => r.summary && r.verdicts);
  const sentences = judged.flatMap((r) => r.verdicts!);
  return {
    model,
    produced: mean(pos.map((r) => (r.summary ? 1 : 0))),
    abstained: mean(neg.map((r) => (r.summary ? 0 : 1))),
    faithfulSentence: sentences.length ? mean(sentences.map((v) => (v ? 1 : 0))) : null,
    fullySupported: judged.length ? mean(judged.map((r) => (r.verdicts!.every(Boolean) ? 1 : 0))) : null,
    p50s: percentile(mine.map((r) => r.ms), 50) / 1000,
    p95s: percentile(mine.map((r) => r.ms), 95) / 1000,
  };
});

console.log(`\nÖrneklem: ${sample.length} sorgu · embedding: ${EMBEDDING_MODEL} · hakem: ${JUDGE_MODEL} (${process.env.HARDWARE ?? "işlemci, ekran kartı yok"})`);
console.log("| Model | Özet üretti (pozitif) | Alakasızda çekindi | Cümle sadakati (hakem) | Tamamen kaynaklı özet | Süre p50 / p95 |");
console.log("|---|---|---|---|---|---|");
for (const r of summaryRows) {
  const self = r.model === JUDGE_MODEL ? " ⚠️ hakemle aynı model" : "";
  console.log(`| ${r.model}${self} | ${p(r.produced)} | ${p(r.abstained)} | ${p(r.faithfulSentence)} | ${p(r.fullySupported)} | ${r.p50s.toFixed(1)} / ${r.p95s.toFixed(1)} sn |`);
}

const out = new URL("../rag/results/", import.meta.url);
mkdirSync(out, { recursive: true });
const date = new Date().toISOString().slice(0, 10);
writeFileSync(new URL(`summary-${SAMPLE}-${date}.json`, out), JSON.stringify({ date, embedding: EMBEDDING_MODEL, judge: JUDGE_MODEL, models: summaryRows, rows }, null, 2));

// Elle puanlama formu (ürün modeli): ekip "insan_sadakat" (1 = her bilgi kaynakta var, 0 = yok) ve "insan_fayda" (1-5) doldurur.
const csvCell = (s: string) => `"${s.replace(/"/g, '""')}"`;
const manual = rows.filter((r) => r.model === MANUAL_MODEL && r.summary);
const csv = [
  ["id", "soru", "kaynaklar", "ozet", "hakem", "insan_sadakat", "insan_fayda", "not"].join(","),
  ...manual.map((r) =>
    [
      r.id,
      csvCell(r.query),
      csvCell(r.sources.map((id, i) => `[${i + 1}] ${byId.get(id)!.answer}`).join("\n")),
      csvCell(r.summary!.text),
      r.verdicts ? (r.verdicts.every(Boolean) ? "1" : "0") : "",
      "",
      "",
      "",
    ].join(","),
  ),
].join("\n");
writeFileSync(new URL(`summary-manual-${MANUAL_MODEL.replace(/[:/]/g, "-")}-${SAMPLE}-${date}.csv`, out), csv);
console.log(`\nSonuçlar ve elle puanlama formu: ${out.pathname}`);
await core.close();
await handle.pool.end();
