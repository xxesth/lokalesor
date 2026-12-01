// Ortam değişkenleri (kökteki .env). Hatalı değerde açılışta durur.
export interface WorkerEnv {
  databaseUrl: string;
  /** boşsa sadece yedek tarama çalışır (ADR-037) */
  redisUrl: string | undefined;
  config: string | undefined;
  tz: string | undefined;
  production: boolean;
  /** aynı anda işlenen süre işi sayısı */
  concurrency: number;
  /** yedek tarama aralığı: Redis yokken yeniden atamadaki en büyük gecikme */
  sweepIntervalMs: number;
  /** anlamsal arama indeksi (ADR-039); OLLAMA_URL yoksa kapalı */
  ollamaUrl: string | undefined;
  embeddingModel: string;
}

function positiveInt(raw: string | undefined, fallback: number, name: string): number {
  const n = Number(raw ?? fallback);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error(`${name} pozitif bir tam sayı olmalı.`);
  return n;
}

export function readEnv(env: NodeJS.ProcessEnv = process.env): WorkerEnv {
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL gerekli.");
  return {
    databaseUrl,
    redisUrl: env.REDIS_URL?.trim() || undefined,
    config: env.LOKALE_CONFIG,
    tz: env.LOKALE_TZ,
    production: env.NODE_ENV === "production",
    concurrency: positiveInt(env.WORKER_CONCURRENCY, 10, "WORKER_CONCURRENCY"),
    sweepIntervalMs: positiveInt(env.SWEEP_INTERVAL_MS, 15_000, "SWEEP_INTERVAL_MS"),
    ollamaUrl: env.OLLAMA_URL?.trim() || undefined,
    embeddingModel: env.EMBEDDING_MODEL?.trim() || "bge-m3",
  };
}
