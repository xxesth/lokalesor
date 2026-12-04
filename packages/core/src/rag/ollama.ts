// Ollama uygulamaları (yerel model, ADR-039). Ollama'nın HTTP API'si: /api/embed ve /api/chat.
// Zaman aşımı zorunlu: model yavaşsa ya da Ollama kapalıysa çağıran hızlıca vazgeçip yedek yola geçer.
import type { EmbeddingProvider, TextGenerator } from "./providers";

async function postOnce<T>(baseUrl: string, path: string, body: unknown, timeoutMs: number): Promise<T> {
  const res = await fetch(new URL(path, baseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Ollama ${path} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/**
 * Birden fazla Ollama kopyası (RAG ölçeklenebilirliği, todo 4): `baseUrl` virgülle ayrılmış adres listesi olabilir.
 * İstekler sırayla dağıtılır; hata veren kopya atlanıp sıradakine geçilir (hepsi hata verirse son hata fırlar).
 * Ollama durum tutmaz, bu yüzden ayrı bir yük dengeleyici gerekmez. Her kopya modeli kendi belleğine yükler.
 */
export function ollamaPool(baseUrl: string) {
  const urls = baseUrl.split(",").map((u) => u.trim()).filter(Boolean);
  if (!urls.length) throw new Error("OLLAMA_URL boş.");
  let next = 0;
  return {
    urls,
    async post<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
      const start = next;
      next = (next + 1) % urls.length;
      let lastErr: unknown;
      for (let i = 0; i < urls.length; i++) {
        try {
          return await postOnce<T>(urls[(start + i) % urls.length]!, path, body, timeoutMs);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr;
    },
  };
}

export function ollamaEmbeddings(opts: { baseUrl: string; model: string; timeoutMs?: number }): EmbeddingProvider {
  const pool = ollamaPool(opts.baseUrl);
  return {
    model: opts.model,
    async embed(texts) {
      if (!texts.length) return [];
      const out = await pool.post<{ embeddings: number[][] }>("/api/embed", { model: opts.model, input: texts }, opts.timeoutMs ?? 5_000);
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
  const pool = ollamaPool(opts.baseUrl);
  return {
    model: opts.model,
    async generate({ system, user, schema }) {
      const out = await pool.post<{ message: { content: string } }>(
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
