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
import { registerErrorHandlers } from "@/plugins/errors";

export function buildServer({ logger = true } = {}) {
  const app = Fastify({
    logger,
    logController: new LogController({ requestIdLogLabel: "requestId" }),
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandlers(app);

  app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: { title: "Lokale Sor API", version: "0.0.0" },
    },
    transform: jsonSchemaTransform,
  });
  app.register(swaggerUi, { routePrefix: "/api/docs" });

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
