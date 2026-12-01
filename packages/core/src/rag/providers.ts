// RAG sağlayıcı arayüzleri (ADR-039). Model ve çalıştırma ortamı (Ollama, bir API, test için sahte) bu arayüzlerin
// arkasında değişir; arama, indeksleme ve özet kodu hangisinin kullanıldığını bilmez.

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
}
