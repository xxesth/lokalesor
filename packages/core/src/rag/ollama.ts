// Ollama uygulamaları (yerel model, ADR-039). Ollama'nın HTTP API'si: /api/embed ve /api/chat.
// Zaman aşımı zorunlu: model yavaşsa ya da Ollama kapalıysa çağıran hızlıca vazgeçip yedek yola geçer.
import type { EmbeddingProvider, TextGenerator } from "./providers";

async function post<T>(baseUrl: string, path: string, body: unknown, timeoutMs: number): Promise<T> {
  const res = await fetch(new URL(path, baseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Ollama ${path} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

export function ollamaEmbeddings(opts: { baseUrl: string; model: string; timeoutMs?: number }): EmbeddingProvider {
  return {
    model: opts.model,
    async embed(texts) {
      if (!texts.length) return [];
      const out = await post<{ embeddings: number[][] }>(opts.baseUrl, "/api/embed", { model: opts.model, input: texts }, opts.timeoutMs ?? 5_000);
      if (out.embeddings.length !== texts.length) throw new Error("Ollama beklenen sayıda vektör döndürmedi.");
      return out.embeddings;
    },
  };
}

export function ollamaGenerator(opts: {
  baseUrl: string;
  model: string;
  timeoutMs?: number;
  temperature?: number;
  /** düşünen modellerde (ör. qwen3) uzun ara akıl yürütmeyi kapatır; verilmezse gönderilmez */
  think?: boolean;
}): TextGenerator {
  return {
    model: opts.model,
    async generate({ system, user, schema }) {
      const out = await post<{ message: { content: string } }>(
        opts.baseUrl,
        "/api/chat",
        {
          model: opts.model,
          stream: false,
          // şema verilirse Ollama çıktıyı ona uyan JSON'a zorlar (küçük modellerde biçim hatasını önler)
          ...(schema ? { format: schema } : {}),
          ...(opts.think === undefined ? {} : { think: opts.think }),
          // düşük sıcaklık: özet kaynaklara sadık ve tekrarlanabilir olsun
          options: { temperature: opts.temperature ?? 0.1 },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        },
        opts.timeoutMs ?? 60_000,
      );
      return out.message.content.trim();
    },
  };
}
