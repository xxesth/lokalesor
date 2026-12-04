import { createDb } from "@lokale/db";
import { cachedEmbeddings, createRedis, limitedGenerator, ollamaEmbeddings, ollamaGenerator, type RagProviders } from "@lokale/core";
import { createAvatarStorage } from "@/avatar-storage";
import { createAccountMailer } from "@/account-mail";
import { buildServer } from "@/server";

const port = Number(process.env.API_PORT ?? 4000);
// konteynerde 0.0.0.0: Caddy başka bir konteynerden bağlanır
const host = process.env.API_HOST ?? "127.0.0.1";
const production = process.env.NODE_ENV === "production";
const demo = !production && process.env.LOKALE_DEMO_AUTH === "true";
const databaseUrl = process.env.DATABASE_URL;
const redisUrl = process.env.REDIS_URL?.trim() || undefined;
const deadlineSetting = process.env.LOKALE_REASSIGN_AFTER_MINUTES?.trim();
const reassignAfterMinutes = production || !deadlineSetting ? undefined : Number(deadlineSetting);
const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL ?? (production ? undefined : `http://127.0.0.1:${port}`);
const authConfig = databaseUrl && secret && secret.length >= 32 && baseURL ? { databaseUrl, secret, baseURL } : null;

if ((demo || production) && !authConfig) {
  throw new Error("Oturum için DATABASE_URL, production'da BETTER_AUTH_URL ve en az 32 karakterlik BETTER_AUTH_SECRET gerekli.");
}
// REDIS_URL production'da da isteğe bağlı (ADR-037): yoksa core uyarır, yeniden atamayı worker'ın yedek taraması yapar.
if (reassignAfterMinutes !== undefined && (!Number.isSafeInteger(reassignAfterMinutes) || reassignAfterMinutes < 1)) {
  throw new Error("LOKALE_REASSIGN_AFTER_MINUTES pozitif bir tam sayı olmalı.");
}

// Anlamsal arama ve özet (ADR-039): OLLAMA_URL verilirse açılır. Yoksa arama tam metin, özet kapalı.
const ollamaUrl = process.env.OLLAMA_URL?.trim();
// Sorgu embedding'leri Redis'te 1 saat önbelleklenir (yazarken aynı metin tekrar modele gitmez). Redis yoksa önbelleksiz.
const ragCache = ollamaUrl && redisUrl ? createRedis(redisUrl, "producer") : null;
ragCache?.on("error", () => {}); // bağlantı hatası core'da loglanıyor; önbellek sessizce devre dışı kalır
const rag: RagProviders = ollamaUrl
  ? {
      embeddings: cachedEmbeddings(
        ollamaEmbeddings({ baseUrl: ollamaUrl, model: process.env.EMBEDDING_MODEL ?? "bge-m3", timeoutMs: 3_000 }),
        ragCache,
      ),
      // api kopyası başına aynı anda en çok SUMMARY_MAX_CONCURRENCY özet; fazlası beklemeden "özet yok" alır
      generator: limitedGenerator(
        ollamaGenerator({ baseUrl: ollamaUrl, model: process.env.SUMMARY_MODEL ?? "gemma3:4b", timeoutMs: 90_000 }),
        Number(process.env.SUMMARY_MAX_CONCURRENCY ?? 2),
      ),
      cache: ragCache,
    }
  : {};

const database = authConfig ? createDb(authConfig.databaseUrl) : undefined;
const avatarStorage = database ? createAvatarStorage(process.env) : undefined;
const sendAccountEmail = createAccountMailer(process.env, production);
const app = buildServer({
  auth: authConfig && database ? { db: database.db, baseURL: authConfig.baseURL, secret: authConfig.secret, demo, production, sendAccountEmail } : undefined,
  realtimeTokenSecret: process.env.REALTIME_TOKEN_SECRET?.trim() || undefined,
  avatarStorage,
  rag,
  core: {
    redisUrl, config: process.env.LOKALE_CONFIG, reassignAfterMinutes,
    tz: process.env.LOKALE_TZ, devOverrides: !production,
  },
});
if (database) app.addHook("onClose", async () => database.pool.end());
if (avatarStorage) app.addHook("onClose", async () => avatarStorage.close());
if (ragCache) app.addHook("onClose", async () => ragCache.disconnect());

// Düzgün kapanış: yeni istek alma, süren istekleri bitir, bağlantıları kapat.
let closing = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    app.log.info({ signal }, "kapanıyor");
    void app.close().finally(() => process.exit(0));
  });
}

try {
  await app.listen({ host, port });
} catch (error) {
  app.log.error({ err: error }, "api başlatılamadı");
  await app.close();
  process.exitCode = 1;
}
