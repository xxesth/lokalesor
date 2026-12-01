import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, reportInput } from "@lokale/contracts";
import { report, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { runIdempotent } from "@/plugins/idempotency";
import type { createSessionReader } from "@/plugins/session";

export function registerReportRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.report.method,
    url: ROUTES.report.path,
    schema: {
      description: "Bir kullanıcı veya cevap hakkındaki şikâyetini kaydeder. Aynı şikâyeti tekrar göndermek yeni kayıt oluşturmaz.",
      body: reportInput,
      response: { 204: z.null().describe("Şikâyetin alındı.") },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await runIdempotent(core, request, reply, session.user.id, () => report(core, session.user.id, request.body));
      return reply.code(204).send(null);
    },
  });
}
