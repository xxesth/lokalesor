import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, reportInput } from "@lokale/contracts";
import { report, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";

export function registerReportRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.report.method,
    url: ROUTES.report.path,
    schema: {
      description: "Records a report about a user or answer. Repeating the same report is safe.",
      body: reportInput,
      response: { 204: z.null().describe("Report received.") },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await report(core, session.user.id, request.body);
      return reply.code(204).send(null);
    },
  });
}
