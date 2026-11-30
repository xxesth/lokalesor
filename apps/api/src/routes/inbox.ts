import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES } from "@lokale/contracts";
import { getInbox, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import type { createSessionReader } from "@/plugins/session";
import { inboxResponse } from "@/schemas/questions";

export function registerInboxRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.getInbox.method,
    url: ROUTES.getInbox.path,
    schema: {
      description: "Lists the signed-in user's pending assignments, answers today, and daily capacity.",
      response: { 200: inboxResponse },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return getInbox(core, session.user.id);
    },
  });
}
