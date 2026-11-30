// Kanal yetkisi (architecture.md → Realtime protokolü, madde 3).
// inbox:{x} ve notifications:{x} sadece x = token sahibi. question:* ve pool:* giriş yapmış herkese açık:
// olay veri taşımaz, veri api'den yetki kontrolüyle okunur.
import type { Channel } from "@lokale/contracts";

/** Bir bağlantının dinleyebileceği en çok kanal (ekranda aynı anda birkaç kanal yeter). */
export const MAX_CHANNELS = 20;

const CHANNEL_RE = /^(question|inbox|notifications|pool):([A-Za-z0-9_-]{1,64})$/;
const PRIVATE = new Set(["inbox", "notifications"]);

export type ChannelCheck = { ok: true; channels: Channel[] } | { ok: false; reason: "invalid" | "forbidden" };

export function authorizeChannels(raw: string | undefined, userId: string): ChannelCheck {
  const list = [...new Set((raw ?? "").split(",").map((c) => c.trim()).filter(Boolean))];
  if (!list.length || list.length > MAX_CHANNELS) return { ok: false, reason: "invalid" };
  for (const c of list) {
    const m = CHANNEL_RE.exec(c);
    if (!m) return { ok: false, reason: "invalid" };
    if (PRIVATE.has(m[1]!) && m[2] !== userId) return { ok: false, reason: "forbidden" };
  }
  return { ok: true, channels: list as Channel[] };
}

/** Redis'ten gelen kanal adı geçerli mi (yayıncı hatalı bir şey yazarsa iletme). */
export const isChannel = (c: string): c is Channel => CHANNEL_RE.test(c);
