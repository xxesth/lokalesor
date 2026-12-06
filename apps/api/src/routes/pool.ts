import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, listPageQuery, listPageResponse, poolAnswerInput } from "@lokale/contracts";
import { answerFromPool, listOpenPool, openPoolCity, pageOpenPool, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { runIdempotent } from "@/plugins/idempotency";
import type { createSessionReader } from "@/plugins/session";
import { answerResponse, poolItemResponse } from "@/schemas/questions";

export function registerPoolRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listOpenPool.method,
    url: ROUTES.listOpenPool.path,
    schema: {
      description: "Lokal modunda seçtiğin şehrin açık havuzunu en eskiden en yeniye listeler.",
      querystring: listPageQuery,
      response: { 200: z.union([
        listPageResponse(poolItemResponse).extend({ totalCount: z.number().int().nullable() }),
        z.array(poolItemResponse),
      ]) },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      const city = openPoolCity(session);
      if (Object.keys(request.query).length) return pageOpenPool(core, session.user.id, request.query, city);
      return listOpenPool(core, session.user.id, city);
    },
  });
  app.route({
    method: ROUTES.answerFromPool.method,
    url: ROUTES.answerFromPool.path,
    schema: {
      description: "Açık havuzdaki bir soruyu cevaplar. İlk gönderilen cevap kabul edilir.",
      params: poolAnswerInput.pick({ questionId: true }),
      body: poolAnswerInput.omit({ questionId: true }),
      response: { 201: answerResponse },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      return reply.code(201).send(await runIdempotent(core, request, reply, session.user.id, () => answerFromPool(core, session.user.id, {
        ...request.body, questionId: request.params.questionId,
      }, openPoolCity(session))));
    },
  });
}
