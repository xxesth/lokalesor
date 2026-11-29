import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "@fastify/type-provider-zod";
import Fastify, { LogController } from "fastify";
import { z } from "zod";
import type { AuthOptions } from "@/auth";
import { registerErrorHandlers } from "@/plugins/errors";
import { registerSessionRoutes } from "@/routes/session";

export function buildServer({ logger = true, auth }: { logger?: boolean; auth?: AuthOptions } = {}) {
  const app = Fastify({
    logger,
    logController: new LogController({ requestIdLogLabel: "requestId" }),
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandlers(app);
  app.decorateRequest("user", null);

  app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: { title: "Lokale Sor API", version: "0.0.0" },
    },
    transform: jsonSchemaTransform,
  });
  app.register(swaggerUi, { routePrefix: "/api/docs" });
  if (auth) app.register(async (instance) => registerSessionRoutes(instance, auth));

  // Register the route after Swagger so it appears in the OpenAPI document.
  app.after(() => {
    app.get("/api/health", {
      schema: {
        description: "Checks whether the API can respond to HTTP requests.",
        response: { 200: z.object({ status: z.literal("ok") }) },
      },
    }, async () => ({ status: "ok" as const }));
  });

  return app;
}
