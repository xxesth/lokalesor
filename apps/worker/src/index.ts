// Worker servisi (ADR-020): BullMQ işlerini çalıştırır. İş mantığı core'da; burası sadece giriş noktası.
// Birden fazla kopya çalışabilir: core satırları SKIP LOCKED ile kilitler, tekrarlayan iş tek kez planlanır.
import { QUEUES, createCore, createRedis } from "@lokale/core";
import { Queue, Worker } from "bullmq";
import { pino } from "pino";
import { readEnv } from "./env";
import { assignmentDeadline } from "./jobs/assignment-deadline";
import { MAINTENANCE_JOBS, maintenance } from "./jobs/maintenance";

const log = pino({ name: "worker" });

// `pnpm dev` bütün servisleri açar. Mock modunda (Redis yok) worker'a iş düşmez: uyar ve çık, web çalışmaya devam etsin.
if (!process.env.REDIS_URL?.trim() && process.env.NODE_ENV !== "production") {
  log.warn({}, "REDIS_URL yok, worker başlatılmadı (mock modu). Faz 2 için: docker compose up -d ve .env");
  process.exit(0);
}
const env = readEnv();

const core = createCore({
  databaseUrl: env.databaseUrl,
  redisUrl: env.redisUrl,
  config: env.config,
  tz: env.tz,
  devOverrides: !env.production,
  log,
  dbPoolMax: env.concurrency + 2,
});

// BullMQ worker'ı bloklayan komut kullanır: her worker kendi bağlantısını alır.
const deadlineWorker = new Worker(QUEUES.assignmentDeadline, assignmentDeadline(core.ctx), {
  connection: createRedis(env.redisUrl),
  concurrency: env.concurrency,
});
const maintenanceWorker = new Worker(QUEUES.maintenance, maintenance(core.ctx), {
  connection: createRedis(env.redisUrl),
  concurrency: 1,
});

const maintenanceQueue = new Queue(QUEUES.maintenance, { connection: core.redis });
// upsert: kaç kopya açılırsa açılsın tek zamanlayıcı olur.
await maintenanceQueue.upsertJobScheduler(
  MAINTENANCE_JOBS.sweepExpired.name,
  { every: MAINTENANCE_JOBS.sweepExpired.everyMs },
  { name: MAINTENANCE_JOBS.sweepExpired.name, opts: { removeOnComplete: true, removeOnFail: 100 } },
);

for (const w of [deadlineWorker, maintenanceWorker]) {
  w.on("completed", (job, result) => log.info({ queue: w.name, job: job.name, id: job.id, result }, "iş bitti"));
  w.on("failed", (job, err) => log.error({ queue: w.name, job: job?.name, id: job?.id, err }, "iş başarısız"));
  w.on("error", (err) => log.error({ queue: w.name, err }, "worker hatası"));
}
log.info({ concurrency: env.concurrency }, "worker hazır");

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  log.info({ signal }, "kapanıyor: yeni iş alınmıyor, süren işler bekleniyor");
  // Süren iş 10 sn'de bitmezse zorla çık; BullMQ yarım kalan işi başka kopyaya tekrar verir.
  const force = setTimeout(() => {
    log.error({}, "kapanış zaman aşımı");
    process.exit(1);
  }, 10_000);
  force.unref();
  try {
    await Promise.all([deadlineWorker.close(), maintenanceWorker.close()]);
    await maintenanceQueue.close();
    await core.close();
    process.exit(0);
  } catch (err) {
    log.error({ err }, "kapanış hatası");
    process.exit(1);
  }
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
