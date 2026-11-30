import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, settingsPatch } from "@lokale/contracts";
import { updateSettings, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import type { createSessionReader } from "@/plugins/session";
import { userResponse } from "@/schemas/users";

export function registerSettingsRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.updateSettings.method,
    url: ROUTES.updateSettings.path,
    schema: {
      description: "Updates the signed-in user's daily assignment limit, home district, or interests.",
      body: settingsPatch,
      response: { 200: userResponse },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return updateSettings(core, session.user.id, request.body);
    },
  });
}
