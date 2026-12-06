import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "@fastify/type-provider-zod";
import { attachCore, type AvatarStorage, type CoreOptions, type RagProviders } from "@lokale/core";
import Fastify, { LogController } from "fastify";
import { z } from "zod";
import type { AuthOptions } from "@/auth";
import { registerErrorHandlers } from "@/plugins/errors";
import { registerAnswerRoutes } from "@/routes/answers";
import { registerArchiveRoutes } from "@/routes/archive";
import { registerAssignmentRoutes } from "@/routes/assignments";
import { registerAvatarRoutes } from "@/routes/avatar";
import { registerBlockRoutes } from "@/routes/blocks";
import { registerDevRoutes } from "@/routes/dev";
import { registerInboxRoutes } from "@/routes/inbox";
import { registerItineraryRoutes } from "@/routes/itineraries";
import { registerLocalRoutes } from "@/routes/locals";
import { registerNotificationRoutes } from "@/routes/notifications";
import { registerPoolRoutes } from "@/routes/pool";
import { registerQuestionRoutes } from "@/routes/questions";
import { registerRealtimeTokenRoute } from "@/routes/realtime-token";
import { registerReportRoutes } from "@/routes/reports";
import { registerSessionRoutes } from "@/routes/session";
import { registerSettingsRoutes } from "@/routes/settings";

export function buildServer({ logger = true, auth, core, realtimeTokenSecret, avatarStorage, rag }: {
  logger?: boolean;
  auth?: AuthOptions;
  core?: CoreOptions;
  realtimeTokenSecret?: string;
  avatarStorage?: AvatarStorage;
  /** anlamsal arama ve özet (ADR-039); yoksa arama tam metin, özet kapalı */
  rag?: RagProviders;
} = {}) {
  if (realtimeTokenSecret && realtimeTokenSecret.length < 32) {
    throw new Error("REALTIME_TOKEN_SECRET must be at least 32 characters.");
  }
  const app = Fastify({
    logger,
    trustProxy: auth?.production ? (_address, hop) => hop === 0 : false,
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
  if (auth) {
    app.register(async (instance) => {
      await instance.register(multipart);
      const sessionReader = registerSessionRoutes(instance, auth);
      const attached = attachCore(auth.db, instance.log, core);
      instance.addHook("onClose", attached.close);
      registerQuestionRoutes(instance, attached.ctx, sessionReader);
      registerInboxRoutes(instance, attached.ctx, sessionReader);
      registerLocalRoutes(instance, attached.ctx, sessionReader);
      registerItineraryRoutes(instance, attached.ctx, sessionReader);
      registerNotificationRoutes(instance, attached.ctx, sessionReader);
      registerSettingsRoutes(instance, attached.ctx, sessionReader);
      registerAvatarRoutes(instance, attached.ctx, sessionReader, avatarStorage);
      registerAnswerRoutes(instance, attached.ctx, sessionReader);
      registerArchiveRoutes(instance, attached.ctx, sessionReader, rag);
      registerAssignmentRoutes(instance, attached.ctx, sessionReader);
      registerPoolRoutes(instance, attached.ctx, sessionReader);
      registerBlockRoutes(instance, attached.ctx, sessionReader);
      registerReportRoutes(instance, attached.ctx, sessionReader);
      registerRealtimeTokenRoute(instance, sessionReader, realtimeTokenSecret);
      if (auth.demo && !auth.production) registerDevRoutes(instance, attached, sessionReader, avatarStorage);
    });
  }

  // Register the route after Swagger so it appears in the OpenAPI document.
  app.after(() => {
    app.get("/api/health", {
      schema: {
        description: "API'nin HTTP isteklerine yanıt verip vermediğini kontrol eder.",
        response: { 200: z.object({ status: z.literal("ok") }) },
      },
    }, async () => ({ status: "ok" as const }));
  });

  return app;
}
