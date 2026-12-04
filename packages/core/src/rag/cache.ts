// Sorgu embedding önbelleği (RAG ölçeklenebilirliği, todo 2). Turist yazarken aynı ya da benzer metin tekrar tekrar
// vektöre çevrilir; aynı metin için Ollama'ya bir saat boyunca tekrar gidilmez. Vektör float32 olarak saklanır
// (1024 boyut = 4 KB). Redis yoksa ya da hata verirse doğrudan sağlayıcıya gidilir (ADR-037 ilkesi).
import { createHash } from "node:crypto";
import type { Redis } from "ioredis";
import type { Logger } from "../context";
import type { EmbeddingProvider } from "./providers";

/** Aynı anlamdaki yazımları tek anahtara indirger: boşluk ve büyük/küçük harf farkı önemsiz. */
export const normalizeQuery = (text: string) => text.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");

const keyOf = (model: string, text: string) => `emb:${model}:${createHash("sha1").update(normalizeQuery(text)).digest("hex")}`;
const toBuffer = (v: number[]) => Buffer.from(new Float32Array(v).buffer);
// Redis'ten gelen Buffer paylaşılan bir havuzun içinden, 4'e bölünmeyen bir adresten başlayabilir: Float32Array
// hizalı bellek ister, önce kopyalanır (aksi hâlde RangeError ve arama sessizce tam metne düşerdi; testte bulundu).
const fromBuffer = (b: Buffer) => Array.from(new Float32Array(new Uint8Array(b).buffer));

export function cachedEmbeddings(
  provider: EmbeddingProvider,
  redis: Redis | null,
  opts: { ttlSec?: number; log?: Logger } = {},
): EmbeddingProvider {
  if (!redis) return provider;
  const ttl = opts.ttlSec ?? 3600;
  return {
    model: provider.model,
    async embed(texts) {
      if (!texts.length) return [];
      const keys = texts.map((t) => keyOf(provider.model, t));
      let cached: (Buffer | null)[];
      try {
        cached = await redis.mgetBuffer(...keys);
      } catch (err) {
        opts.log?.warn({ err }, "embedding önbelleği okunamadı; doğrudan modele gidiliyor");
        return provider.embed(texts);
      }
      const missing = texts.map((t, i) => (cached[i] ? null : { t, i })).filter((x) => x !== null);
      const out: number[][] = cached.map((b) => (b ? fromBuffer(b) : []));
      if (missing.length) {
        const fresh = await provider.embed(missing.map((m) => m.t));
        const p = redis.pipeline();
        missing.forEach((m, j) => {
          out[m.i] = fresh[j]!;
          p.set(keys[m.i]!, toBuffer(fresh[j]!), "EX", ttl);
        });
        await p.exec().catch((err: unknown) => opts.log?.warn({ err }, "embedding önbelleğe yazılamadı"));
      }
      return out;
    },
  };
}
