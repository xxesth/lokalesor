import { buildServer } from "@/server";

const app = buildServer();

try {
  await app.listen({ host: "127.0.0.1", port: Number(process.env.API_PORT ?? 4000) });
} catch (error) {
  app.log.error({ err: error }, "Failed to start the API");
  process.exitCode = 1;
}
