// Realtime servisi (ADR-019): SSE bağlantılarını tutar, Redis'teki sinyalleri ilgili bağlantılara iletir.
// Durum sadece bellekte: kopyalar yatayda çoğaltılır, her kopya Redis'e abone olur.
import { Hub } from "./hub";
import { subscribeToRedis } from "./redis-subscriber";
import { buildServer } from "./server";
import { secretKey } from "./token";

const HEARTBEAT_MS = 25_000;

const redisUrl = process.env.REDIS_URL?.trim();
const secret = process.env.REALTIME_TOKEN_SECRET ?? "";
const port = Number(process.env.REALTIME_PORT ?? 4001);
const host = process.env.REALTIME_HOST ?? "127.0.0.1";
if (!redisUrl) {
  // `pnpm dev` bütün servisleri açar; mock modunda (Redis yok) realtime gereksiz: uyar ve çık.
  if (process.env.NODE_ENV === "production") throw new Error("REDIS_URL gerekli: realtime olayları Redis pub/sub'dan alır.");
  console.warn("[realtime] REDIS_URL yok, başlatılmadı (mock modu). Faz 2 için: docker compose up -d ve .env");
  process.exit(0);
}

const hub = new Hub();
const app = buildServer({ hub, key: secretKey(secret), logger: { name: "realtime" } });
const redis = await subscribeToRedis(redisUrl, hub, app.log);
const heartbeat = setInterval(() => hub.heartbeat(), HEARTBEAT_MS);

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  app.log.info({ signal, connections: hub.size }, "kapanıyor");
  clearInterval(heartbeat);
  // Bağlantıları kapat: istemciler yeni token alıp başka kopyaya bağlanır.
  hub.closeAll();
  await app.close();
  redis.disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

await app.listen({ host, port });
