// Embedding önbelleği, gerçek Redis (REDIS_URL yoksa atlanır; CI'da var).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRedis } from "../infra/redis";
import { cachedEmbeddings, normalizeQuery } from "./cache";
import type { EmbeddingProvider } from "./providers";

const url = process.env.REDIS_URL?.trim();

function counting(): EmbeddingProvider & { calls: string[][] } {
  const calls: string[][] = [];
  return { model: `test-${Date.now()}-${Math.random()}`, calls, embed: async (t) => (calls.push(t), t.map((x) => [x.length, 0.5, -1])) };
}

describe("normalizeQuery", () => {
  it("boşluk ve büyük/küçük harf farkını (Türkçe) yok sayar", () => {
    expect(normalizeQuery("  KADIKÖY'de   Balık ")).toBe(normalizeQuery("kadıköy'de balık"));
  });
});

describe.skipIf(!url)("cachedEmbeddings (gerçek Redis)", () => {
  const redis = url ? createRedis(url, "producer") : null;
  // Bu bağlantı komutları kuyruğa almaz (ADR-037): hazır olmadan gelen komut önbelleği atlar. Test hazır olmasını bekler.
  beforeAll(async () => {
    if (redis && redis.status !== "ready") await new Promise((r) => redis.once("ready", r));
  });
  afterAll(() => redis?.disconnect());

  it("aynı metin ikinci kez modele gitmez; karışık partide sadece eksikler gider", async () => {
    const p = counting();
    const c = cachedEmbeddings(p, redis);
    const [first] = await c.embed(["Kadıköy'de balık"]);
    expect(await c.embed(["  kadıköy'de BALIK "])).toEqual([first]); // normalize: aynı anahtar, önbellekten
    expect(p.calls).toHaveLength(1);
    const [again, other] = await c.embed(["Kadıköy'de balık", "Moda'da kahve"]);
    expect(again).toEqual(first);
    expect(other).toEqual((await p.embed(["Moda'da kahve"]))[0]);
    expect(p.calls.slice(0, 2)).toEqual([["Kadıköy'de balık"], ["Moda'da kahve"]]); // ikinci partide sadece eksik gitti
  });

  it("Redis'e ulaşılamazsa doğrudan modele gider, hata vermez", async () => {
    const broken = createRedis("redis://127.0.0.1:1", "producer");
    broken.on("error", () => {});
    const p = counting();
    expect(await cachedEmbeddings(p, broken).embed(["a b c"])).toEqual(await p.embed(["a b c"]));
    expect(p.calls).toHaveLength(2); // önbelleksiz yol + karşılaştırma çağrısı
    broken.disconnect();
  });
});
