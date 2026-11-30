// Ortam değişkenleri (kökteki .env). Eksik ya da hatalı değerde açılışta durur.
export interface WorkerEnv {
  databaseUrl: string;
  redisUrl: string;
  config: string | undefined;
  tz: string | undefined;
  production: boolean;
  /** aynı anda işlenen süre işi sayısı */
  concurrency: number;
}

export function readEnv(env: NodeJS.ProcessEnv = process.env): WorkerEnv {
  const databaseUrl = env.DATABASE_URL?.trim();
  // Worker'ın varlık sebebi BullMQ: Redis'siz çalışamaz (ADR-035 sadece api için).
  const redisUrl = env.REDIS_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL gerekli.");
  if (!redisUrl) throw new Error("REDIS_URL gerekli: worker BullMQ kuyruklarını Redis'ten okur.");
  const concurrency = Number(env.WORKER_CONCURRENCY ?? 10);
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error("WORKER_CONCURRENCY pozitif bir tam sayı olmalı.");
  return {
    databaseUrl,
    redisUrl,
    config: env.LOKALE_CONFIG,
    tz: env.LOKALE_TZ,
    production: env.NODE_ENV === "production",
    concurrency,
  };
}
