import type { ChannelEvent } from "@lokale/contracts";
import { SignJWT } from "jose";
import { afterEach, describe, expect, it } from "vitest";
import { authorizeChannels, MAX_CHANNELS } from "./channels";
import { Hub, type Connection } from "./hub";
import { parseRedisEvent } from "./redis-subscriber";
import { buildServer } from "./server";
import { secretKey } from "./token";

const SECRET = "test-secret-en-az-32-karakter-olmali-xx";
const key = secretKey(SECRET);

// core/realtime-token.ts ile aynı biçim (HS256, sub = userId)
async function sign(userId: string, expiresInSec = 300, k = key) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt(now).setExpirationTime(now + expiresInSec).sign(k);
}

describe("authorizeChannels", () => {
  it("kendi özel kanallarına ve herkese açık kanallara izin verir", () => {
    expect(authorizeChannels("inbox:u1,notifications:u1,question:q9,pool:istanbul", "u1")).toEqual({
      ok: true,
      channels: ["inbox:u1", "notifications:u1", "question:q9", "pool:istanbul"],
    });
  });
  it("başkasının gelen kutusunu reddeder", () => {
    expect(authorizeChannels("question:q1,inbox:u2", "u1")).toEqual({ ok: false, reason: "forbidden" });
    expect(authorizeChannels("notifications:u2", "u1")).toEqual({ ok: false, reason: "forbidden" });
  });
  it("boş, bilinmeyen ya da çok fazla kanalı reddeder", () => {
    expect(authorizeChannels("", "u1")).toEqual({ ok: false, reason: "invalid" });
    expect(authorizeChannels("admin:all", "u1")).toEqual({ ok: false, reason: "invalid" });
    expect(authorizeChannels("question:a b", "u1")).toEqual({ ok: false, reason: "invalid" });
    const many = Array.from({ length: MAX_CHANNELS + 1 }, (_, i) => `question:q${i}`).join(",");
    expect(authorizeChannels(many, "u1")).toEqual({ ok: false, reason: "invalid" });
  });
});

function fakeConn(userId: string, channels: string[], pending = 0) {
  const out: string[] = [];
  let closed = false;
  const conn: Connection = {
    userId,
    channels: channels as Connection["channels"],
    write: (c) => (out.push(c), true),
    pending: () => pending,
    close: () => void (closed = true),
  };
  return { conn, out, isClosed: () => closed };
}

describe("Hub", () => {
  const e = (channel: string): ChannelEvent => ({ channel: channel as ChannelEvent["channel"], type: "changed", at: 1 });

  it("olayı sadece o kanalın abonelerine yazar", () => {
    const hub = new Hub();
    const a = fakeConn("u1", ["question:q1", "inbox:u1"]);
    const b = fakeConn("u2", ["question:q2"]);
    hub.add(a.conn);
    hub.add(b.conn);
    expect(hub.dispatch(e("question:q1"))).toBe(1);
    expect(a.out).toEqual([`event: changed\ndata: {"channel":"question:q1","type":"changed","at":1}\n\n`]);
    expect(b.out).toEqual([]);
    hub.remove(a.conn);
    expect(hub.dispatch(e("question:q1"))).toBe(0);
    expect(hub.size).toBe(1);
  });

  it("tamponu dolan yavaş istemciyi kapatır", () => {
    const hub = new Hub();
    const slow = fakeConn("u1", ["question:q1"], 1_000_000);
    hub.add(slow.conn);
    expect(hub.dispatch(e("question:q1"))).toBe(0);
    expect(slow.isClosed()).toBe(true);
    expect(hub.size).toBe(0);
  });

  it("resyncAll her kanala bir olay yollar", () => {
    const hub = new Hub();
    const a = fakeConn("u1", ["question:q1", "pool:istanbul"]);
    hub.add(a.conn);
    hub.resyncAll(5);
    expect(a.out).toHaveLength(2);
  });
});

describe("parseRedisEvent", () => {
  it("evt: önekli geçerli kanalı çözer, geçersizi atar", () => {
    expect(parseRedisEvent("evt:question:q1", '{"channel":"question:q1","type":"changed","at":7}')).toEqual({
      channel: "question:q1",
      type: "changed",
      at: 7,
    });
    expect(parseRedisEvent("evt:hack:x", "{}")).toBeNull();
    expect(parseRedisEvent("other:question:q1", "{}")).toBeNull();
    expect(parseRedisEvent("evt:question:q1", "bozuk")).toBeNull();
  });
});

describe("GET /events", () => {
  let close: () => Promise<void> = async () => {};
  afterEach(() => close());

  async function start() {
    const hub = new Hub();
    const app = buildServer({ hub, key });
    const address = await app.listen({ host: "127.0.0.1", port: 0 });
    close = async () => {
      hub.closeAll();
      await app.close();
    };
    return { hub, base: address };
  }

  it("token yoksa ya da geçersizse 401, başkasının kanalına 403", async () => {
    const { base } = await start();
    expect((await fetch(`${base}/events?channels=question:q1`)).status).toBe(401);
    const wrongKey = secretKey("baska-bir-secret-en-az-32-karakter-xx");
    expect((await fetch(`${base}/events?token=${await sign("u1", 300, wrongKey)}&channels=question:q1`)).status).toBe(401);
    expect((await fetch(`${base}/events?token=${await sign("u1", -10)}&channels=question:q1`)).status).toBe(401);
    expect((await fetch(`${base}/events?token=${await sign("u1")}&channels=inbox:u2`)).status).toBe(403);
    expect((await fetch(`${base}/events?token=${await sign("u1")}&channels=`)).status).toBe(400);
  });

  it("bağlanınca olayları akış olarak alır, kopunca hub'dan çıkar", async () => {
    const { hub, base } = await start();
    const ctrl = new AbortController();
    const res = await fetch(`${base}/events?token=${await sign("u1")}&channels=inbox:u1,question:q1`, { signal: ctrl.signal });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(res.headers.get("cache-control")).toContain("no-transform");

    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let text = "";
    const readUntil = async (needle: string) => {
      while (!text.includes(needle)) {
        const { value, done } = await reader.read();
        if (done) throw new Error("akış bitti");
        text += dec.decode(value, { stream: true });
      }
    };
    await readUntil("retry: 3000");
    expect(hub.size).toBe(1);

    hub.dispatch({ channel: "question:q2", type: "changed", at: 1 }); // abone değil
    hub.dispatch({ channel: "question:q1", type: "changed", at: 2 });
    await readUntil('"at":2');
    expect(text).not.toContain("question:q2");

    ctrl.abort();
    await expect.poll(() => hub.size).toBe(0);
  });
});
