// RAG sağlayıcı arayüzleri (ADR-039). Model ve çalıştırma ortamı (Ollama, bir API, test için sahte) bu arayüzlerin
// arkasında değişir; arama, indeksleme ve özet kodu hangisinin kullanıldığını bilmez.
import type { Redis } from "ioredis";

/** Metni anlamsal vektöre çevirir. Aynı model hem arşiv metnini hem sorguyu çevirmelidir. */
export interface EmbeddingProvider {
  /** veritabanında vektörün yanında saklanır; model değişince eski vektörler kullanılmaz */
  readonly model: string;
  embed(texts: string[]): Promise<number[][]>;
}

/** Komuttan metin üretir (özet). `schema` verilirse çıktı o JSON şemasına uyan bir JSON metnidir. */
export interface TextGenerator {
  readonly model: string;
  generate(prompt: { system: string; user: string; schema?: object }): Promise<string>;
}

/** api ve worker'a verilen RAG bağımlılıkları. Biri yoksa ilgili özellik kapalıdır (arama tam metne düşer). */
export interface RagProviders {
  embeddings?: EmbeddingProvider;
  generator?: TextGenerator;
  /** özet önbelleği (Redis); yoksa her istekte üretilir */
  cache?: Redis | null;
}

/** Üretici meşgul: eşzamanlılık sınırı doldu (limitedGenerator). Özet gösterilmez, istek beklemez. */
export class GeneratorBusy extends Error {
  constructor() {
    super("Özet üretici meşgul.");
  }
}

/**
 * Aynı anda en fazla `max` üretim. Fazlası BEKLEMEDEN GeneratorBusy alır: özet isteğe bağlıdır, kuyrukta bekleyip
 * zaman aşımına düşmesi kullanıcıya bir şey kazandırmaz ve modeli boğar. api kopyası başına uygulanır.
 */
export function limitedGenerator(generator: TextGenerator, max: number): TextGenerator {
  let active = 0;
  return {
    model: generator.model,
    async generate(prompt) {
      if (active >= max) throw new GeneratorBusy();
      active++;
      try {
        return await generator.generate(prompt);
      } finally {
        active--;
      }
    },
  };
}
