// Servis başlangıcı: api ve worker `createCore(env)` ile bağlamı kurar, kapanışta `close()` çağırır.
import { createDb, type Db } from "@lokale/db";
import type { CoreContext, EffectSink, Logger } from "./context";
import { publish } from "./infra/publish";
import { createDeadlineQueue, scheduleDeadlines } from "./infra/queue";
import { createRedis, type Redis } from "./infra/redis";
import { baseConfig, redisRuntime } from "./runtime";

export interface CoreOptions {
  redisUrl?: string;
  config?: string;
  reassignAfterMinutes?: number;
  tz?: string;
  /** Enables the development clock and deadline overrides. */
  devOverrides?: boolean;
}

export interface CoreEnv extends CoreOptions {
  databaseUrl: string;
  redisUrl: string;
  devOverrides: boolean;
  log: Logger;
  dbPoolMax?: number;
}

export interface Core {
  ctx: CoreContext;
  redis: Redis;
  close(): Promise<void>;
}

function connectRedis(db: Db, log: Logger, url: string, options: CoreOptions): Core {
  const redis = createRedis(url);
  const queue = createDeadlineQueue(redis);
  const effects: EffectSink = {
    publish: (channels, at) => publish(redis, channels, at),
    scheduleDeadlines: (jobs, now) => scheduleDeadlines(queue, jobs, now),
  };
  const ctx: CoreContext = {
    db,
    effects,
    runtime: redisRuntime(redis, {
      cfg: baseConfig(options.config, options.reassignAfterMinutes),
      tz: options.tz ?? "Europe/Istanbul", devOverrides: options.devOverrides ?? false,
    }),
    log,
  };
  return {
    ctx,
    redis,
    async close() {
      try {
        await queue.close();
      } finally {
        redis.disconnect();
      }
    },
  };
}

export function attachCore(db: Db, log: Logger, options: CoreOptions = {}): Pick<Core, "ctx" | "close"> {
  if (options.redisUrl) return connectRedis(db, log, options.redisUrl, options);

  // PostgreSQL-only development mode keeps assignment writes but skips external delivery.
  const cfg = baseConfig(options.config, options.reassignAfterMinutes);
  const tz = options.tz ?? "Europe/Istanbul";
  return {
    ctx: {
      db,
      log,
      runtime: { load: async () => ({ now: Date.now(), cfg, tz }) },
      effects: { publish: async () => {}, scheduleDeadlines: async () => {} },
    },
    close: async () => {},
  };
}

export function createCore(env: CoreEnv): Core {
  const { db, pool } = createDb(env.databaseUrl, { max: env.dbPoolMax });
  const core = connectRedis(db, env.log, env.redisUrl, env);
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
