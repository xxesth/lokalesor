import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES } from "@lokale/contracts";
import { declineAssignment, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";

export function registerAssignmentRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.declineAssignment.method,
    url: ROUTES.declineAssignment.path,
    schema: {
      description: "Lets the assigned local decline a pending assignment so the question can be reassigned or moved to the open pool.",
      params: z.object({ id: z.string().min(1) }),
      response: { 204: z.null().describe("Assignment declined.") },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await declineAssignment(core, session.user.id, request.params.id);
      return reply.code(204).send(null);
    },
  });
}
