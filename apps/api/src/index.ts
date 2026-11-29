import { createDb } from "@lokale/db";
import { buildServer } from "@/server";

const port = Number(process.env.API_PORT ?? 4000);
const production = process.env.NODE_ENV === "production";
const demo = !production && process.env.LOKALE_DEMO_AUTH === "true";
const databaseUrl = process.env.DATABASE_URL;
const redisUrl = process.env.REDIS_URL?.trim() || undefined;
const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL ?? (production ? undefined : `http://127.0.0.1:${port}`);
const authConfig = databaseUrl && secret && secret.length >= 32 && baseURL ? { databaseUrl, secret, baseURL } : null;

if ((demo || production) && !authConfig) {
  throw new Error("Authentication requires DATABASE_URL, BETTER_AUTH_URL in production, and a BETTER_AUTH_SECRET of at least 32 characters.");
}
if (production && !redisUrl) throw new Error("REDIS_URL is required for production assignment delivery.");

const database = authConfig ? createDb(authConfig.databaseUrl) : undefined;
const app = buildServer({
  auth: authConfig && database ? { db: database.db, baseURL: authConfig.baseURL, secret: authConfig.secret, demo, production } : undefined,
  core: {
    redisUrl, config: process.env.LOKALE_CONFIG, tz: process.env.LOKALE_TZ, devOverrides: !production,
  },
});
if (database) app.addHook("onClose", async () => database.pool.end());

try {
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  app.log.error({ err: error }, "Failed to start the API");
  await app.close();
  process.exitCode = 1;
}
