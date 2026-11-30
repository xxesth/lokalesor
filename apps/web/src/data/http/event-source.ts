// Realtime istemcisi (Faz 2): bütün kanal abonelikleri tek bir EventSource bağlantısından geçer.
// Akış: token al (POST /api/realtime/token) → GET /events?token&channels → koparsa yeni token ile yeniden bağlan.
// Bağlantı yokken (realtime ya da Redis düştü) her `pollMs`'de kanallara "değişti" denir: ekranlar tazelemeyle
// güncel kalır, bağlantı gelince durur (ADR-037).
// http-repository `subscribe` fonksiyonunu buna bağlar; bileşenler useChannel ile kullanır.
import { isRepoError, type Channel, type ChannelEvent, type RealtimeTokenResponse } from "@lokale/contracts";
import type { Unsubscribe } from "../repository";

type Listener = (e: ChannelEvent) => void;

export interface RealtimeClientOptions {
  fetchToken: () => Promise<RealtimeTokenResponse>;
  /** varsayılan "/events" (geliştirmede Next, yayında Caddy realtime servisine yönlendirir) */
  url?: string;
  /** testte sahte sınıf verilir */
  EventSourceImpl?: new (url: string) => EventSource;
  /** art arda başarısız denemelerde bekleme (ms); son değer tekrar eder */
  backoffMs?: readonly number[];
  /** aynı anda gelen abonelikleri tek bağlantıda toplamak için bekleme (ms) */
  batchMs?: number;
  /** bağlantı yokken tazeleme aralığı (ms) */
  pollMs?: number;
}

export interface RealtimeClient {
  subscribe(channel: Channel, cb: Listener): Unsubscribe;
  /** oturum kapanınca: bağlantıyı ve bütün abonelikleri bırakır */
  close(): void;
}

const DEFAULT_BACKOFF = [1_000, 2_000, 5_000, 10_000, 30_000] as const;

export function createRealtimeClient(opts: RealtimeClientOptions): RealtimeClient {
  const url = opts.url ?? "/events";
  const ES = opts.EventSourceImpl ?? EventSource;
  const backoff = opts.backoffMs ?? DEFAULT_BACKOFF;
  const batchMs = opts.batchMs ?? 50;
  const pollMs = opts.pollMs ?? 15_000;

  const listeners = new Map<Channel, Set<Listener>>();
  let es: EventSource | null = null;
  /** bağlı olunan kanal listesi (sıralı, virgülle) */
  let connectedKey = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  /** her bağlanma denemesi bir sürüm alır; eski denemenin geç gelen sonucu atılır */
  let generation = 0;
  /** koptuktan sonra açılınca arada kaçan olaylar için herkese "değişti" denir */
  let resyncOnOpen = false;
  let poll: ReturnType<typeof setInterval> | null = null;

  const channelKey = () => [...listeners.keys()].sort().join(",");

  function emit(e: ChannelEvent) {
    for (const cb of [...(listeners.get(e.channel) ?? [])]) cb(e);
  }

  function emitAll() {
    const at = Date.now();
    for (const ch of [...listeners.keys()]) emit({ channel: ch, type: "changed", at });
  }

  function startPolling() {
    poll ??= setInterval(emitAll, pollMs);
  }

  function stopPolling() {
    if (poll) clearInterval(poll);
    poll = null;
  }

  function disconnect() {
    generation++;
    es?.close();
    es = null;
    connectedKey = "";
  }

  function schedule(delay: number) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void connect();
    }, delay);
  }

  function retry() {
    resyncOnOpen = true;
    startPolling();
    schedule(backoff[Math.min(failures, backoff.length - 1)]!);
    failures++;
  }

  async function connect() {
    const key = channelKey();
    if (key === connectedKey && es) return;
    disconnect();
    if (!key) {
      stopPolling();
      return;
    }
    const gen = generation;

    let token: RealtimeTokenResponse;
    try {
      token = await opts.fetchToken();
    } catch (err) {
      if (gen !== generation) return;
      // Oturum yoksa denemenin anlamı yok; yeni abonelik (ör. girişten sonra) tekrar dener.
      if (isRepoError(err) && err.code === "UNAUTHENTICATED") {
        stopPolling();
        return;
      }
      retry();
      return;
    }
    if (gen !== generation) return;

    const source = new ES(`${url}?token=${encodeURIComponent(token.token)}&channels=${encodeURIComponent(key)}`);
    es = source;
    connectedKey = key;
    source.addEventListener("changed", (m) => {
      try {
        const e = JSON.parse((m as MessageEvent<string>).data) as ChannelEvent;
        emit(e);
      } catch {
        // bozuk olay: yok say
      }
    });
    source.onopen = () => {
      failures = 0;
      stopPolling();
      if (!resyncOnOpen) return;
      resyncOnOpen = false;
      emitAll();
    };
    source.onerror = () => {
      if (gen !== generation) return;
      // Tarayıcının kendi yeniden denemesi eski (süresi dolmuş olabilecek) token'ı kullanır: kapatıp yeni token al.
      disconnect();
      retry();
    };
  }

  return {
    subscribe(channel, cb) {
      let set = listeners.get(channel);
      const isNew = !set;
      if (!set) listeners.set(channel, (set = new Set()));
      set.add(cb);
      if (isNew) schedule(batchMs);
      return () => {
        const s = listeners.get(channel);
        if (!s?.delete(cb) || s.size) return;
        listeners.delete(channel);
        schedule(batchMs);
      };
    },
    close() {
      if (timer) clearTimeout(timer);
      timer = null;
      listeners.clear();
      failures = 0;
      resyncOnOpen = false;
      stopPolling();
      disconnect();
    },
  };
}
