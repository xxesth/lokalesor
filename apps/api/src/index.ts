import { createDb } from "@lokale/db";
import { createAvatarStorage } from "@/avatar-storage";
import { buildServer } from "@/server";

const port = Number(process.env.API_PORT ?? 4000);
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
  throw new Error("Authentication requires DATABASE_URL, BETTER_AUTH_URL in production, and a BETTER_AUTH_SECRET of at least 32 characters.");
}
if (production && !redisUrl) throw new Error("REDIS_URL is required for production assignment delivery.");
if (reassignAfterMinutes !== undefined && (!Number.isSafeInteger(reassignAfterMinutes) || reassignAfterMinutes < 1)) {
  throw new Error("LOKALE_REASSIGN_AFTER_MINUTES must be a positive whole number.");
}

const database = authConfig ? createDb(authConfig.databaseUrl) : undefined;
const avatarStorage = database ? createAvatarStorage(process.env) : undefined;
const app = buildServer({
  auth: authConfig && database ? { db: database.db, baseURL: authConfig.baseURL, secret: authConfig.secret, demo, production } : undefined,
  realtimeTokenSecret: process.env.REALTIME_TOKEN_SECRET?.trim() || undefined,
  avatarStorage,
  core: {
    redisUrl, config: process.env.LOKALE_CONFIG, reassignAfterMinutes,
    tz: process.env.LOKALE_TZ, devOverrides: !production,
  },
});
if (database) app.addHook("onClose", async () => database.pool.end());
if (avatarStorage) app.addHook("onClose", async () => avatarStorage.close());

try {
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  app.log.error({ err: error }, "Failed to start the API");
  await app.close();
  process.exitCode = 1;
}
