import { RepoError, type ChannelEvent } from "@lokale/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRealtimeClient } from "./event-source";

class FakeES {
  static all: FakeES[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private handlers: ((m: { data: string }) => void)[] = [];
  constructor(public url: string) {
    FakeES.all.push(this);
  }
  addEventListener(_type: string, h: (m: { data: string }) => void) {
    this.handlers.push(h);
  }
  close() {
    this.closed = true;
  }
  open() {
    this.onopen?.();
  }
  fail() {
    this.onerror?.();
  }
  send(e: ChannelEvent) {
    for (const h of this.handlers) h({ data: JSON.stringify(e) });
  }
  get channels() {
    return decodeURIComponent(new URL(this.url, "http://x").searchParams.get("channels") ?? "");
  }
  get token() {
    return new URL(this.url, "http://x").searchParams.get("token");
  }
}
const live = () => FakeES.all.filter((e) => !e.closed);

let tokenNo = 0;
const fetchToken = vi.fn(async () => ({ token: `t${++tokenNo}`, expiresAt: Date.now() + 300_000 }));

function client(extra: Partial<Parameters<typeof createRealtimeClient>[0]> = {}) {
  return createRealtimeClient({
    fetchToken,
    EventSourceImpl: FakeES as unknown as new (url: string) => EventSource,
    backoffMs: [1_000, 5_000],
    pollMs: 15_000,
    ...extra,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeES.all = [];
  tokenNo = 0;
  fetchToken.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("createRealtimeClient", () => {
  it("aynı anda gelen abonelikleri tek bağlantıda toplar ve olayı doğru dinleyiciye iletir", async () => {
    const c = client();
    const a = vi.fn();
    const b = vi.fn();
    c.subscribe("question:q1", a);
    c.subscribe("inbox:u1", b);
    await vi.advanceTimersByTimeAsync(60);

    expect(fetchToken).toHaveBeenCalledTimes(1);
    expect(live()).toHaveLength(1);
    expect(live()[0]!.channels).toBe("inbox:u1,question:q1");
    expect(live()[0]!.token).toBe("t1");

    live()[0]!.send({ channel: "question:q1", type: "changed", at: 1 });
    expect(a).toHaveBeenCalledWith({ channel: "question:q1", type: "changed", at: 1 });
    expect(b).not.toHaveBeenCalled();
  });

  it("kanal listesi değişince yeniden bağlanır, son abonelik gidince bağlantıyı kapatır", async () => {
    const c = client();
    const off1 = c.subscribe("question:q1", vi.fn());
    await vi.advanceTimersByTimeAsync(60);
    const off2 = c.subscribe("question:q2", vi.fn());
    await vi.advanceTimersByTimeAsync(60);
    expect(live()).toHaveLength(1);
    expect(live()[0]!.channels).toBe("question:q1,question:q2");

    off1();
    off2();
    await vi.advanceTimersByTimeAsync(60);
    expect(live()).toHaveLength(0);
  });

  it("aynı kanala ikinci dinleyici bağlantıyı yenilemez", async () => {
    const c = client();
    c.subscribe("question:q1", vi.fn());
    await vi.advanceTimersByTimeAsync(60);
    const off = c.subscribe("question:q1", vi.fn());
    off();
    await vi.advanceTimersByTimeAsync(60);
    expect(FakeES.all).toHaveLength(1);
    expect(fetchToken).toHaveBeenCalledTimes(1);
  });

  it("koparsa yeni token ile geri çekilerek bağlanır ve açılınca kaçan olaylar için tazeler", async () => {
    const c = client();
    const cb = vi.fn();
    c.subscribe("question:q1", cb);
    await vi.advanceTimersByTimeAsync(60);
    live()[0]!.open();
    expect(cb).not.toHaveBeenCalled(); // ilk açılışta tazeleme yok

    live()[0]!.fail();
    expect(live()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(999);
    expect(FakeES.all).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(live()).toHaveLength(1);
    expect(live()[0]!.token).toBe("t2");

    live()[0]!.open();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0]![0]).toMatchObject({ channel: "question:q1", type: "changed" });
  });

  it("art arda hatalarda bekleme süresi artar, başarılı açılış sıfırlar", async () => {
    const c = client();
    c.subscribe("question:q1", vi.fn());
    await vi.advanceTimersByTimeAsync(60);
    live()[0]!.fail();
    await vi.advanceTimersByTimeAsync(1_000);
    live()[0]!.fail();
    await vi.advanceTimersByTimeAsync(4_999);
    expect(FakeES.all).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeES.all).toHaveLength(3);
    live()[0]!.open();
    live()[0]!.fail();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeES.all).toHaveLength(4);
  });

  it("token alınamazsa tekrar dener; oturum yoksa denemez", async () => {
    fetchToken.mockRejectedValueOnce(new Error("ağ"));
    const c = client();
    c.subscribe("question:q1", vi.fn());
    await vi.advanceTimersByTimeAsync(60);
    expect(live()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(live()).toHaveLength(1);

    c.close();
    fetchToken.mockRejectedValue(new RepoError("UNAUTHENTICATED"));
    c.subscribe("question:q2", vi.fn());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchToken).toHaveBeenCalledTimes(3);
    expect(live()).toHaveLength(0);
    fetchToken.mockReset();
    fetchToken.mockImplementation(async () => ({ token: `t${++tokenNo}`, expiresAt: Date.now() + 300_000 }));
  });

  it("token beklenirken liste değişirse eski sonuç atılır", async () => {
    let release!: () => void;
    fetchToken.mockImplementationOnce(
      () => new Promise((r) => (release = () => r({ token: "eski", expiresAt: 0 }))),
    );
    const c = client();
    c.subscribe("question:q1", vi.fn());
    await vi.advanceTimersByTimeAsync(60);
    c.subscribe("question:q2", vi.fn());
    await vi.advanceTimersByTimeAsync(60);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(live()).toHaveLength(1);
    expect(live()[0]!.token).not.toBe("eski");
    expect(live()[0]!.channels).toBe("question:q1,question:q2");
  });

  it("bağlantı yokken kanalları düzenli tazeler, bağlantı gelince durur", async () => {
    // realtime hiç açılmıyor: her deneme hata veriyor
    const c = client({ backoffMs: [60_000] });
    const cb = vi.fn();
    c.subscribe("question:q1", cb);
    await vi.advanceTimersByTimeAsync(60);
    live()[0]!.fail();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(cb).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(cb).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(15_000); // 60 sn: yeniden bağlandı
    live()[0]!.open(); // açılınca bir kez tazeler, tazeleme durur
    expect(cb).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(cb).toHaveBeenCalledTimes(5);
  });

  it("bağlantı sağlamken tazeleme yapmaz", async () => {
    const c = client();
    const cb = vi.fn();
    c.subscribe("question:q1", cb);
    await vi.advanceTimersByTimeAsync(60);
    live()[0]!.open();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(cb).not.toHaveBeenCalled();
    c.close();
  });
});
