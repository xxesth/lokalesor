// RAG getirme benchmark'ı (ADR-039). Ürünün arama kodunu (core/rag) etiketli Türkçe veri setinde ölçer.
// Çalıştırma: docker compose --profile ai up -d  →  pnpm --filter @lokale/bench rag:retrieval
// Ortam: BENCH_DATABASE_URL (varsayılan .../lokale_bench; her çalıştırmada SIFIRLANIR), OLLAMA_URL
import { mkdirSync, writeFileSync } from "node:fs";
import { attachCore, indexPendingEmbeddings, ollamaEmbeddings, searchArchive, type EmbedSource, type EmbeddingProvider, type SearchStrategy } from "@lokale/core";
import { benchQueries, CITY, corpus, loadBenchDb, validateDataset, type BenchQuery } from "./dataset";
import { hitAt, mean, percentile, precisionAt, prf, recallAt, reciprocalRank } from "./metrics";

const BENCH_DB = process.env.BENCH_DATABASE_URL ?? "postgres://lokale:lokale@localhost:5432/lokale_bench";
const OLLAMA = process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";

interface Config {
  name: string;
  strategy: SearchStrategy;
  model?: string;
  source?: EmbedSource;
}

const CONFIGS: Config[] = [
  { name: "Tam metin (bugünkü)", strategy: "fulltext" },
  { name: "Vektör · bge-m3 · soru", strategy: "vector", model: "bge-m3", source: "question" },
  { name: "Vektör · bge-m3 · soru+cevap", strategy: "vector", model: "bge-m3", source: "question+answer" },
  { name: "Hibrit · bge-m3 · soru", strategy: "hybrid", model: "bge-m3", source: "question" },
  { name: "Vektör · granite-278m · soru", strategy: "vector", model: "granite-embedding:278m", source: "question" },
  { name: "Hibrit · granite-278m · soru", strategy: "hybrid", model: "granite-embedding:278m", source: "question" },
];

/** Aynı model, farklı kaynak metni: veritabanında ayrı anahtarla saklansın diye model adı ayrılır. */
function embedderFor(c: Config): EmbeddingProvider | undefined {
  if (!c.model) return undefined;
  const base = ollamaEmbeddings({ baseUrl: OLLAMA, model: c.model, timeoutMs: 120_000 });
  const key = c.source === "question+answer" ? `${c.model}#qa` : c.model;
  return { model: key, embed: (t) => base.embed(t) };
}

const log = { info() {}, warn: (o: object, m?: string) => console.warn(m, o), error: (o: object, m?: string) => console.error(m, o) };
const pct = (x: number) => `${(100 * x).toFixed(1)}`;
const grid = Array.from({ length: 25 }, (_, i) => Math.round((0.4 + i * 0.025) * 1000) / 1000);

validateDataset();
const handle = await loadBenchDb(BENCH_DB);
const core = attachCore(handle.db, log, {});
const positives = benchQueries.filter((q) => q.type !== "negative");
const negatives = benchQueries.filter((q) => q.type === "negative");
const duplicates = benchQueries.filter((q) => q.type === "duplicate");
console.log(`Veri: ${corpus.length} arşiv kaydı, ${benchQueries.length} sorgu (${duplicates.length} yinelenen, ${positives.length - duplicates.length} ilgili, ${negatives.length} negatif)\n`);

const results: Record<string, unknown>[] = [];
for (const c of CONFIGS) {
  const embedder = embedderFor(c);
  let indexMs = 0;
  if (embedder) {
    try {
      const t = performance.now();
      while ((await indexPendingEmbeddings(core.ctx, embedder, { batchSize: 16, source: c.source })) > 0);
      indexMs = performance.now() - t;
    } catch (err) {
      console.warn(`${c.name}: atlandı (${(err as Error).message.slice(0, 120)})`);
      continue;
    }
  }

  const runs: { q: BenchQuery; ms: number; ids: string[]; sims: (number | null)[]; used: SearchStrategy }[] = [];
  for (const q of benchQueries) {
    const t = performance.now();
    const r = await searchArchive(core.ctx, { city: CITY, text: q.query }, { strategy: c.strategy, embeddings: embedder, limit: 10, candidates: 20 });
    runs.push({ q, ms: performance.now() - t, ids: r.hits.map((h) => h.answerId), sims: r.hits.map((h) => h.similarity), used: r.used });
  }
  if (runs.some((r) => r.used !== c.strategy)) console.warn(`${c.name}: bazı sorgular tam metne düştü`);

  const pos = runs.filter((r) => r.q.type !== "negative");
  const rel = (r: (typeof runs)[number]) => new Set<string>(r.q.relevant);
  const metrics = {
    hit1: mean(pos.map((r) => hitAt(r.ids, rel(r), 1))),
    hit3: mean(pos.map((r) => hitAt(r.ids, rel(r), 3))),
    p3: mean(pos.map((r) => precisionAt(r.ids, rel(r), 3))),
    r3: mean(pos.map((r) => recallAt(r.ids, rel(r), 3))),
    mrr: mean(pos.map((r) => reciprocalRank(r.ids, rel(r), 10))),
    dupTop1: mean(runs.filter((r) => r.q.type === "duplicate").map((r) => (r.ids[0] === r.q.duplicateOf ? 1 : 0))),
    // tam metinde negatif sorguda hiç sonuç dönmemesi (eşiksiz tek "boş" ölçüsü)
    negEmpty: mean(runs.filter((r) => r.q.type === "negative").map((r) => (r.ids.length === 0 ? 1 : 0))),
    p50ms: percentile(runs.map((r) => r.ms), 50),
    p95ms: percentile(runs.map((r) => r.ms), 95),
    indexMsPerDoc: embedder ? indexMs / corpus.length : null,
  };

  // Eşik analizi (sadece benzerlik puanı olan yapılandırmalar):
  // - gösterim eşiği: negatif sorguda hiçbir şey gösterme, pozitifte ilgili ilk 3'te kalsın
  // - yinelenen eşiği: "bu soru daha önce cevaplandı" uyarısı (en üstteki kayıt doğru ve benzerlik >= eşik)
  let show = null;
  let dup = null;
  let curves = null;
  if (embedder) {
    const showRows = grid.map((t) => {
      const kept = (r: (typeof runs)[number]) => r.ids.filter((_, i) => (r.sims[i] ?? 0) >= t);
      return {
        t,
        posHit3: mean(pos.map((r) => hitAt(kept(r), rel(r), 3))),
        negShown: mean(runs.filter((r) => r.q.type === "negative").map((r) => (kept(r).length ? 1 : 0))),
      };
    });
    show = showRows.reduce((best, x) => (x.posHit3 - x.negShown > best.posHit3 - best.negShown ? x : best));
    const dupRows = grid.map((t) => {
      let tp = 0, fp = 0, fn = 0;
      for (const r of runs) {
        const flagged = (r.sims[0] ?? 0) >= t;
        if (r.q.type === "duplicate") {
          if (flagged && r.ids[0] === r.q.duplicateOf) tp++;
          else {
            fn++;
            if (flagged) fp++;
          }
        } else if (flagged) fp++;
      }
      return { t, ...prf(tp, fp, fn) };
    });
    // yanlış uyarı kullanıcıyı soru sormaktan vazgeçirir: önce kesinlik >= 0.9, sonra en iyi F1
    const safe = dupRows.filter((x) => x.precision >= 0.9);
    dup = (safe.length ? safe : dupRows).reduce((best, x) => (x.f1 > best.f1 ? x : best));
    curves = { show: showRows, dup: dupRows };
  }
  results.push({ config: c, metrics, show, dup, curves });
}

console.log("| Yapılandırma | Hit@1 | Hit@3 | P@3 | R@3 | MRR | Yinelenen doğru (ilk sıra) | p50 / p95 ms |");
console.log("|---|---|---|---|---|---|---|---|");
for (const r of results as { config: Config; metrics: Record<string, number> }[]) {
  const m = r.metrics;
  console.log(`| ${r.config.name} | ${pct(m.hit1!)} | ${pct(m.hit3!)} | ${pct(m.p3!)} | ${pct(m.r3!)} | ${m.mrr!.toFixed(3)} | ${pct(m.dupTop1!)} | ${m.p50ms!.toFixed(0)} / ${m.p95ms!.toFixed(0)} |`);
}
console.log("\n| Yapılandırma | Gösterim eşiği | İlgili ilk 3'te | Negatifte sonuç gösterilen | Yinelenen eşiği | Uyarı kesinliği | Uyarı duyarlılığı | F1 |");
console.log("|---|---|---|---|---|---|---|---|");
for (const r of results as { config: Config; metrics: Record<string, number>; show: Record<string, number> | null; dup: Record<string, number> | null }[]) {
  if (!r.show || !r.dup) {
    console.log(`| ${r.config.name} | — | — | ${pct(1 - r.metrics.negEmpty!)} (eşik yok) | — | — | — | — |`);
    continue;
  }
  console.log(`| ${r.config.name} | ${r.show.t} | ${pct(r.show.posHit3!)} | ${pct(r.show.negShown!)} | ${r.dup.t} | ${pct(r.dup.precision!)} | ${pct(r.dup.recall!)} | ${r.dup.f1!.toFixed(3)} |`);
}

const out = new URL("../rag/results/", import.meta.url);
mkdirSync(out, { recursive: true });
const file = new URL(`retrieval-${new Date().toISOString().slice(0, 10)}.json`, out);
writeFileSync(file, JSON.stringify({ date: new Date().toISOString(), corpus: corpus.length, queries: benchQueries.length, results }, null, 2));
console.log(`\nSonuçlar: ${file.pathname}`);
await core.close();
await handle.pool.end();
