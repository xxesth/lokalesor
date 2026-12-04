// RAG çekirdeği (ADR-039), gerçek Postgres + pgvector. Ollama yerine sahte, deterministik sağlayıcılar:
// embedding kelimeleri 64 boyuta karıştırır (ortak kelime → yüksek benzerlik), üretici sabit JSON döner.
import { answers, answerEmbeddings, questions } from "@lokale/db";
import { DEMO_CONFIG, tokenize } from "@lokale/domain";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { findSimilarAnswers } from "../archive";
import { T0, createTestCore, dbAvailable, insertUser, resetDb, truncateAll, type TestCore } from "../test/harness";
import { indexArchive } from "./indexing";
import { createRedis } from "../infra/redis";
import { GeneratorBusy, limitedGenerator, type EmbeddingProvider, type TextGenerator } from "./providers";
import { findSimilarMatches } from "./similar";
import { summarizeAnswers } from "./summarize";

const DIM = 64;
function bagOfWords(text: string): number[] {
  const v = new Array<number>(DIM).fill(0);
  for (const w of tokenize(text)) {
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    v[h % DIM]! += 1;
  }
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}
let embedCalls = 0;
const fakeEmbedder: EmbeddingProvider = { model: "fake-bow", embed: async (t) => (embedCalls++, t.map(bagOfWords)) };
const broken: EmbeddingProvider = { model: "fake-bow", embed: async () => { throw new Error("ollama kapalı"); } };
const generatorReturning = (out: string | Error): TextGenerator => ({
  model: "fake-llm",
  generate: async () => {
    if (out instanceof Error) throw out;
    return out;
  },
});

const ok = await dbAvailable();

describe.skipIf(!ok)("RAG (gerçek Postgres + pgvector)", () => {
  let t: TestCore;
  const add = async (id: string, question: string, answer: string, archived = true) => {
    await t.handle.db.insert(questions).values({ id: `q-${id}`, touristId: "efe", city: "istanbul", district: "kadikoy", text: question, topic: "local_food", budget: "low", status: "answered" });
    await t.handle.db.insert(answers).values({ id, questionId: `q-${id}`, localId: "mert", text: answer, templateId: null, archived });
  };

  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
  });
  afterAll(async () => t?.close());
  beforeEach(async () => {
    await truncateAll(t);
    t.clock.set({ now: T0, cfg: { ...DEMO_CONFIG, rag: { listMinSimilarity: 0.3, duplicateMinSimilarity: 0.9, listLimit: 3 } } });
    await insertUser(t, { id: "efe", city: "ankara" });
    await insertUser(t, { id: "mert", district: "kadikoy" });
    await add("a1", "Kadıköy'de balık yiyebileceğim uygun bir yer var mı?", "Çarşıdaki balıkçılara bak, akşam kalabalık olur.");
    await add("a2", "Kadıköy'de canlı müzik dinlenecek bar hangisi?", "Barlar sokağında hafta içi de canlı müzik var.");
    await add("a3", "Kadıköy'de balık yiyebileceğim uygun bir yer?", "Arşivde değil, gösterilmemeli.", false);
    embedCalls = 0;
  });

  it("indeksleme: arşivdekiler iki anahtarla (soru, soru+cevap) indekslenir; tekrar çalışınca iş yok; metin değişince yenilenir", async () => {
    expect(await indexArchive(t.ctx, fakeEmbedder)).toBe(4); // 2 arşiv cevabı × 2 indeks; a3 arşivde değil
    expect(await indexArchive(t.ctx, fakeEmbedder)).toBe(0);
    const models = await t.handle.db.selectDistinct({ m: answerEmbeddings.model }).from(answerEmbeddings);
    expect(models.map((x) => x.m).sort()).toEqual(["fake-bow", "fake-bow#qa"]);
    await t.handle.db.update(answers).set({ text: "Artık iskele önündeki tezgâhlara git." }).where(eq(answers.id, "a1"));
    expect(await indexArchive(t.ctx, fakeEmbedder)).toBe(1); // sadece soru+cevap indeksi değişti
  });

  it("arama: benzer olanı listeler, neredeyse aynı soruyu 'yinelenen' işaretler, arşivde olmayanı göstermez", async () => {
    await indexArchive(t.ctx, fakeEmbedder);
    const m = await findSimilarMatches(t.ctx, fakeEmbedder, { city: "istanbul", text: "Kadıköy'de balık yiyebileceğim uygun yer var mı" });
    expect(m.used).toBe("vector");
    expect(m.list[0]?.answerId).toBe("a1");
    expect(m.list.map((x) => x.answerId)).not.toContain("a3");
    expect(m.duplicate?.answerId).toBe("a1");

    const other = await findSimilarMatches(t.ctx, fakeEmbedder, { city: "istanbul", text: "Kadıköy'de canlı müzik ve bar önerisi" });
    expect(other.list[0]?.answerId).toBe("a2");
    expect(other.duplicate).toBeNull();
    // indeksleme 2 çağrı (iki indeks) + sorgu başına 1: iki indeks aynı sorgu vektörüyle aranır
    expect(embedCalls).toBe(4);
  });

  it("embedding çalışmazsa tam metne düşer, yinelenen uyarısı verilmez", async () => {
    const m = await findSimilarMatches(t.ctx, broken, { city: "istanbul", text: "Kadıköy'de balık yiyebileceğim yer" });
    expect(m.used).toBe("fulltext");
    expect(m.list.map((x) => x.answerId)).toContain("a1");
    expect(m.duplicate).toBeNull();
  });

  it("findSimilarAnswers kayıtları doldurur ve benzerliği ekler", async () => {
    await indexArchive(t.ctx, fakeEmbedder);
    const r = await findSimilarAnswers(t.ctx, { embeddings: fakeEmbedder }, { city: "istanbul", text: "Kadıköy'de balık yiyebileceğim uygun yer var mı" });
    expect(r.items[0]).toMatchObject({ questionText: "Kadıköy'de balık yiyebileceğim uygun bir yer var mı?", answer: { id: "a1" } });
    expect(r.items[0]!.similarity).toBeGreaterThan(0.3);
    expect(r.duplicate?.answer.id).toBe("a1");
  });

  it("özet: sadece arşivdeki kaynaklar, kaynak numaraları id'ye çevrilir", async () => {
    const out = JSON.stringify({ cumleler: [{ metin: "Çarşıdaki balıkçılara bak", kaynaklar: [1] }, { metin: "Canlı müzik de var", kaynaklar: [2, 5] }] });
    const s = await summarizeAnswers(t.ctx, generatorReturning(out), { question: "Kadıköy'de akşam ne yapılır?", answerIds: ["a1", "a3", "a2"] });
    // a3 arşivde değil → kaynaklardan çıkar, a2 2. kaynak olur
    expect(s).toEqual({
      text: "Çarşıdaki balıkçılara bak. [1] Canlı müzik de var. [2]",
      sentences: [{ text: "Çarşıdaki balıkçılara bak", sources: ["a1"] }, { text: "Canlı müzik de var", sources: ["a2"] }],
      sources: ["a1", "a2"],
      model: "fake-llm",
    });
  });

  it("özet: model çekinirse, hata verirse ya da üretici yoksa null", async () => {
    const input = { question: "Kadıköy'de diş hekimi?", answerIds: ["a1"] };
    expect(await summarizeAnswers(t.ctx, generatorReturning(JSON.stringify({ cumleler: [] })), input)).toBeNull();
    expect(await summarizeAnswers(t.ctx, generatorReturning(new Error("zaman aşımı")), input)).toBeNull();
    expect(await summarizeAnswers(t.ctx, undefined, input)).toBeNull();
    expect(await summarizeAnswers(t.ctx, generatorReturning("{}"), { ...input, answerIds: ["a3"] })).toBeNull(); // arşivde değil
  });

  it("özet önbelleği: aynı soru ve kaynak bir kez üretilir; çekinme saklanır; hata saklanmaz; cevap değişince yeniden üretilir", async () => {
    const url = process.env.REDIS_URL?.trim();
    if (!url) return; // Redis yoksa (CI'da var) bu senaryo atlanır
    const redis = createRedis(url, "producer");
    if (redis.status !== "ready") await new Promise((r) => redis.once("ready", r));
    try {
      let calls = 0;
      let out: string | Error = JSON.stringify({ cumleler: [{ metin: "Çarşıdaki balıkçılara bak", kaynaklar: [1] }] });
      const gen: TextGenerator = { model: `fake-${Date.now()}`, generate: async () => { calls++; if (out instanceof Error) throw out; return out; } };
      const input = { question: "Kadıköy'de balık nerede yenir?", answerIds: ["a1"] };
      const first = await summarizeAnswers(t.ctx, gen, input, redis);
      expect(await summarizeAnswers(t.ctx, gen, { ...input, question: "  kadıköy'de BALIK nerede yenir? " }, redis)).toEqual(first);
      expect(calls).toBe(1);

      // cevap düzenlendi → anahtar değişir, yeniden üretilir
      await t.handle.db.update(answers).set({ text: "İskele önündeki tezgâhlara git." }).where(eq(answers.id, "a1"));
      await summarizeAnswers(t.ctx, gen, input, redis);
      expect(calls).toBe(2);

      // geçici hata saklanmaz: sonraki istek tekrar dener
      const other = { question: "Kadıköy'de canlı müzik nerede?", answerIds: ["a2"] };
      out = new Error("zaman aşımı");
      expect(await summarizeAnswers(t.ctx, gen, other, redis)).toBeNull();
      out = JSON.stringify({ cumleler: [] }); // bu sefer çekinir
      expect(await summarizeAnswers(t.ctx, gen, other, redis)).toBeNull();
      expect(await summarizeAnswers(t.ctx, gen, other, redis)).toBeNull(); // çekinme önbellekten
      expect(calls).toBe(4);
    } finally {
      redis.disconnect();
    }
  });
});

describe("limitedGenerator", () => {
  it("sınır doluysa beklemeden GeneratorBusy; biten yer açar", async () => {
    let release!: () => void;
    const slow: TextGenerator = { model: "m", generate: () => new Promise((r) => (release = () => r("ok"))) };
    const g = limitedGenerator(slow, 1);
    const first = g.generate({ system: "", user: "" });
    await expect(g.generate({ system: "", user: "" })).rejects.toBeInstanceOf(GeneratorBusy);
    release();
    expect(await first).toBe("ok");
    const again = g.generate({ system: "", user: "" });
    release();
    expect(await again).toBe("ok");
  });
});

