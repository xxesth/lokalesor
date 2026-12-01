// Worker servisi: süresi dolan atamaları sıradaki lokale geçirir. İş mantığı core'da; burası sadece giriş noktası.
// İki yol (ADR-037):
// - BullMQ süre işi (Redis varsa): atama tam süresi dolduğunda işlenir.
// - Yedek tarama (her zaman): Redis yoksa ya da düştüyse en geç SWEEP_INTERVAL_MS sonra işlenir.
// Birden fazla kopya çalışabilir: core satırları SKIP LOCKED ile kilitler.
import { QUEUES, createCore, createRedis, indexArchive, ollamaEmbeddings, purgeIdempotencyKeys, refreshLocalStats, sweepExpired } from "@lokale/core";
import { Worker } from "bullmq";
import { pino } from "pino";
import { readEnv } from "./env";
import { assignmentDeadline } from "./jobs/assignment-deadline";
import { startSweepLoop } from "./sweep-loop";

const log = pino({ name: "worker" });

// `pnpm dev` bütün servisleri açar. Mock modunda (veritabanı yok) worker'a iş düşmez: uyar ve çık, web çalışmaya devam etsin.
if (!process.env.DATABASE_URL?.trim() && process.env.NODE_ENV !== "production") {
  log.warn({}, "DATABASE_URL yok, worker başlatılmadı (mock modu). Faz 2 için: docker compose up -d ve .env");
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

const sweep = startSweepLoop(() => sweepExpired(core.ctx), { intervalMs: env.sweepIntervalMs, log, label: "yedek tarama" });
// 24 saatten eski tekrar güvenliği anahtarlarını sil (ADR-038). Birden fazla kopyada çalışması zararsız.
// Lokal istatistikleri (local_stats görünümü: medyan yanıt süresi, yanıt oranı) 5 dk'da bir yenile. Eşleştirme medyanı
// buradan okur. Birden fazla kopyada sadece biri yeniler (advisory kilit); diğerleri turu atlar.
const stats = startSweepLoop(async () => ((await refreshLocalStats(core.ctx)) ? 1 : 0), { intervalMs: 5 * 60_000, log, label: "istatistik yenileme" });
const purge = startSweepLoop(() => purgeIdempotencyKeys(core.ctx), { intervalMs: 60 * 60_000, log, label: "anahtar temizliği" });
// Arşive eklenen ya da metni değişen cevapları vektöre çevir (ADR-039). İstek yolunda model beklenmez; Ollama
// kapalıysa tur hata verir, loglanır ve bir sonraki turda tekrar denenir. Birden fazla kopyada çalışması zararsız.
const embedder = env.ollamaUrl ? ollamaEmbeddings({ baseUrl: env.ollamaUrl, model: env.embeddingModel, timeoutMs: 60_000 }) : null;
const indexing = embedder
  ? startSweepLoop(() => indexArchive(core.ctx, embedder), { intervalMs: 10_000, log, label: "anlamsal indeks" })
  : null;

// BullMQ worker'ı bloklayan komut kullanır: kendi bağlantısını alır. Redis düşerse kendisi yeniden bağlanır.
const deadlineWorker = env.redisUrl
  ? new Worker(QUEUES.assignmentDeadline, assignmentDeadline(core.ctx), {
      connection: createRedis(env.redisUrl, "blocking"),
      concurrency: env.concurrency,
    })
  : null;
if (deadlineWorker) {
  deadlineWorker.on("completed", (job, result) => log.info({ id: job.id, result }, "süre işi bitti"));
  deadlineWorker.on("failed", (job, err) => log.error({ id: job?.id, err }, "süre işi başarısız"));
  let down = false;
  deadlineWorker.on("error", (err) => {
    if (!down) log.error({ err }, "süre kuyruğuna ulaşılamıyor; yedek tarama devrede");
    down = true;
  });
  deadlineWorker.on("ready", () => (down = false));
}
log.info({ concurrency: env.concurrency, sweepIntervalMs: env.sweepIntervalMs, redis: !!env.redisUrl }, "worker hazır");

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
    await Promise.all([sweep.stop(), stats.stop(), purge.stop(), indexing?.stop(), deadlineWorker?.close()]);
    await core.close();
    process.exit(0);
  } catch (err) {
    log.error({ err }, "kapanış hatası");
    process.exit(1);
  }
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
