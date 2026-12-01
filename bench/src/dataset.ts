// Benchmark verisi (bench/rag/*.json) ve ayrı bench veritabanına yüklenmesi.
// Arşiv kayıtları gerçek tablolara (users, questions, answers) yazılır; böylece ürünün arama kodu olduğu gibi ölçülür.
import { readFileSync } from "node:fs";
import type { Budget, CityId, Topic } from "@lokale/contracts";
import { createDb, runMigrations, type DbHandle } from "@lokale/db";
import { answers, questions, users } from "@lokale/db";

export interface CorpusItem {
  id: string;
  district: string;
  topic: Topic;
  question: string;
  answer: string;
}

export interface BenchQuery {
  id: string;
  type: "duplicate" | "related" | "negative";
  query: string;
  duplicateOf: string | null;
  relevant: string[];
}

const dir = new URL("../rag/", import.meta.url);
export const corpus = JSON.parse(readFileSync(new URL("corpus.json", dir), "utf8")) as CorpusItem[];
export const benchQueries = JSON.parse(readFileSync(new URL("queries.json", dir), "utf8")) as BenchQuery[];
export const CITY: CityId = "istanbul";

/** Veri setinin kendi içinde tutarlı olduğunu denetler (etiketlenen id'ler arşivde var mı). */
export function validateDataset(): void {
  const ids = new Set(corpus.map((c) => c.id));
  if (ids.size !== corpus.length) throw new Error("arşivde tekrarlanan id var");
  for (const q of benchQueries) {
    for (const r of q.relevant) if (!ids.has(r)) throw new Error(`${q.id}: bilinmeyen ilgili kayıt ${r}`);
    if (q.duplicateOf && !q.relevant.includes(q.duplicateOf)) throw new Error(`${q.id}: duplicateOf ilgili listesinde olmalı`);
    if (q.type === "negative" && q.relevant.length) throw new Error(`${q.id}: negatif sorunun ilgilisi olmaz`);
  }
}

/** Bench veritabanını sıfırlar, şemayı kurar, arşivi yükler. Cevap id'si = arşiv id'si. */
export async function loadBenchDb(url: string): Promise<DbHandle> {
  const admin = createDb(url, { max: 1 });
  await admin.pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
  await admin.pool.end();
  await runMigrations(url);

  const handle = createDb(url, { max: 8 });
  const districts = [...new Set(corpus.map((c) => c.district))];
  await handle.db.insert(users).values([
    { id: "bench-tourist", name: "Turist", email: "tourist@bench.local", color: "erik", homeCity: "ankara", interests: [] },
    ...districts.map((d) => ({ id: `bench-${d}`, name: `Lokal ${d}`, email: `${d}@bench.local`, color: "kobalt" as const, homeCity: CITY, homeDistrict: d, interests: [] })),
  ]);
  await handle.db.insert(questions).values(
    corpus.map((c) => ({
      id: `q-${c.id}`, touristId: "bench-tourist", city: CITY, district: c.district, text: c.question, topic: c.topic,
      budget: "low" as Budget, status: "answered" as const, attemptCount: 1,
    })),
  );
  await handle.db.insert(answers).values(
    corpus.map((c) => ({ id: c.id, questionId: `q-${c.id}`, localId: `bench-${c.district}`, text: c.answer, templateId: null, archived: true })),
  );
  return handle;
}
