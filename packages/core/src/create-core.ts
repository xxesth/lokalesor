// Servis başlangıcı: worker `createCore(env)` ile kendi veritabanı havuzunu açar; api Better Auth ile aynı havuzu
// paylaştığı için `attachCore(db, log, options)` kullanır. Kapanışta `close()` çağrılır.
// Redis isteğe bağlıdır (ADR-037): yoksa ya da yanıt vermiyorsa yayın ve süre işi atlanır, istek yine biter.
// Yeniden atamayı worker'ın yedek taraması, ekranı istemcinin tazelemesi telafi eder.
import { createDb, type Db } from "@lokale/db";
import type { CoreContext, EffectSink, Logger } from "./context";
import { publish } from "./infra/publish";
import { createDeadlineQueue, scheduleDeadlines } from "./infra/queue";
import { createRedis, type Redis } from "./infra/redis";
import { baseConfig, redisRuntime } from "./runtime";

export interface CoreOptions {
  /** boşsa Redis'siz çalışır: yayın ve süre işi yok, yedek tarama ve istemci tazelemesi var */
  redisUrl?: string;
  /** "demo" (T = 3 dk) | "default" (T = 30 dk) */
  config?: string;
  /** yerel geliştirmede T'yi dakika olarak ezer */
  reassignAfterMinutes?: number;
  tz?: string;
  /** /dev paneli: zamanı ileri sar ve T ayarı. Production'da false. Redis ister. */
  devOverrides?: boolean;
}

export interface CoreEnv extends CoreOptions {
  databaseUrl: string;
  devOverrides: boolean;
  log: Logger;
  dbPoolMax?: number;
}

export interface Core {
  ctx: CoreContext;
  /** Redis'siz çalışmada null */
  redis: Redis | null;
  close(): Promise<void>;
}

/** Commit sonrası yan etki en çok bu kadar beklenir; sonra hata sayılır ve loglanır (tx.ts). */
export const EFFECT_TIMEOUT_MS = 1_500;
/** Bir yan etki başarısız olunca Redis bu süre denenmez: kesintide her istek beklemesin (devre kesici). */
export const EFFECT_COOLDOWN_MS = 5_000;

export function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what}: ${ms} ms içinde bitmedi (Redis yanıt vermiyor)`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

/** Var olan bir veritabanı bağlantısına core bağlamını kurar. `close()` veritabanını kapatmaz. */
export function attachCore(db: Db, log: Logger, options: CoreOptions = {}): Core {
  const cfg = baseConfig(options.config, options.reassignAfterMinutes);
  const tz = options.tz ?? "Europe/Istanbul";

  if (!options.redisUrl) {
    log.warn({}, "REDIS_URL yok: anlık yayın ve süre işi kapalı; yeniden atama yedek taramayla, ekranlar tazelemeyle güncellenir");
    const ctx: CoreContext = {
      db,
      effects: { publish: async () => {}, scheduleDeadlines: async () => {} },
      runtime: { load: async () => ({ now: Date.now(), cfg, tz }) },
      log,
    };
    return { ctx, redis: null, close: async () => {} };
  }

  const redis = createRedis(options.redisUrl, "producer");
  // Bağlantı hatası olay olarak gelir; dinlenmezse ioredis konsola basar. Tek satır log yeter.
  let redisDown = false;
  redis.on("error", (err) => {
    if (redisDown) return;
    redisDown = true;
    log.error({ err }, "Redis'e ulaşılamıyor; yayın ve süre işi atlanıyor");
  });
  redis.on("ready", () => {
    if (redisDown) log.info({}, "Redis'e yeniden bağlanıldı");
    redisDown = false;
  });
  const queue = createDeadlineQueue(redis);
  queue.on("error", () => {}); // aynı hata yukarıda loglanıyor; dinleyicisiz "error" süreci düşürür

  // Devre kesici: bağlantı hazır değilse ya da az önce hata verdiyse hiç beklemeden atla.
  let skipUntil = 0;
  const guarded = async (what: string, run: () => Promise<void>): Promise<void> => {
    if (redis.status !== "ready" || Date.now() < skipUntil) throw new Error(`${what}: Redis kullanılamıyor, atlandı`);
    try {
      await withTimeout(run(), EFFECT_TIMEOUT_MS, what);
    } catch (err) {
      skipUntil = Date.now() + EFFECT_COOLDOWN_MS;
      throw err;
    }
  };
  const effects: EffectSink = {
    publish: (channels, at) => guarded("realtime yayını", () => publish(redis, channels, at)),
    scheduleDeadlines: (jobs, now) => guarded("süre işi", () => scheduleDeadlines(queue, jobs, now)),
  };
  const ctx: CoreContext = {
    db,
    effects,
    runtime: redisRuntime(redis, { cfg, tz, devOverrides: options.devOverrides ?? false }),
    log,
  };
  return {
    ctx,
    redis,
    async close() {
      await withTimeout(queue.close(), EFFECT_TIMEOUT_MS, "kuyruk kapanışı").catch(() => {});
      redis.disconnect();
    },
  };
}

/** Kendi veritabanı havuzunu açar (worker). `close()` havuzu da kapatır. */
export function createCore(env: CoreEnv): Core {
  const { db, pool } = createDb(env.databaseUrl, { max: env.dbPoolMax });
  const core = attachCore(db, env.log, env);
  return {
    ...core,
    async close() {
      try {
        await core.close();
      } finally {
        await pool.end();
      }
    },
  };
}
