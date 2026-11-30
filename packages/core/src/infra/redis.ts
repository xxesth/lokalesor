import { Redis } from "ioredis";

/**
 * Redis hızlandırıcıdır, doğruluk Postgres'te (ADR-037). Bağlantı türü kullanım yerine göre seçilir:
 * - "producer" (api/core yayın ve kuyruğa ekleme): Redis yoksa komut sıraya alınmaz, hemen hata verir.
 *   Böylece commit edilmiş istek Redis'i beklerken asılı kalmaz; hata loglanır, yedek tarama telafi eder.
 * - "blocking" (BullMQ Worker): BullMQ `maxRetriesPerRequest: null` ister, Redis dönene kadar bekler.
 * Pub/sub aboneliği (realtime) ayrı bağlantı ister; realtime kendi bağlantısını açar.
 */
export type RedisRole = "producer" | "blocking";

export function createRedis(url: string, role: RedisRole = "blocking"): Redis {
  if (role === "producer") {
    return new Redis(url, { enableOfflineQueue: false, maxRetriesPerRequest: 1, commandTimeout: 1_000, connectTimeout: 2_000 });
  }
  return new Redis(url, { maxRetriesPerRequest: null });
}
export type { Redis };
