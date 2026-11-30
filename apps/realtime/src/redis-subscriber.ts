// Redis pub/sub → hub. Abone bağlantı başka komut çalıştıramaz, bu yüzden ayrı bağlantı açılır.
import { redisChannel, type ChannelEvent } from "@lokale/contracts";
import { Redis } from "ioredis";
import { isChannel } from "./channels";
import type { Hub } from "./hub";

const PREFIX = redisChannel("question:x").slice(0, -"question:x".length); // "evt:"

export interface SubscriberLog {
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
}

export function parseRedisEvent(redisCh: string, message: string): ChannelEvent | null {
  if (!redisCh.startsWith(PREFIX)) return null;
  const channel = redisCh.slice(PREFIX.length);
  if (!isChannel(channel)) return null;
  try {
    const e = JSON.parse(message) as Partial<ChannelEvent>;
    return { channel, type: "changed", at: typeof e.at === "number" ? e.at : Date.now() };
  } catch {
    return null;
  }
}

export async function subscribeToRedis(url: string, hub: Hub, log: SubscriberLog): Promise<Redis> {
  const redis = new Redis(url, { maxRetriesPerRequest: null });
  let lostConnection = false;
  redis.on("pmessage", (_pattern: string, ch: string, message: string) => {
    const e = parseRedisEvent(ch, message);
    if (e) hub.dispatch(e);
    else log.warn({ ch }, "geçersiz olay atlandı");
  });
  redis.on("close", () => {
    lostConnection = true;
  });
  // ioredis yeniden bağlanınca aboneliği kendisi yeniler; arada kaçanlar için herkese tazele de.
  redis.on("ready", () => {
    if (!lostConnection) return;
    lostConnection = false;
    log.warn({}, "Redis'e yeniden bağlanıldı, istemciler tazeleniyor");
    hub.resyncAll(Date.now());
  });
  await redis.psubscribe(`${PREFIX}*`);
  return redis;
}
