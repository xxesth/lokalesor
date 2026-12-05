import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, answerPatch, rateAnswerInput, submitAnswerInput } from "@lokale/contracts";
import { likeAnswer, rateAnswer, submitAnswer, updateAnswer, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { runIdempotent } from "@/plugins/idempotency";
import type { createSessionReader } from "@/plugins/session";
import { answerLikesResponse, answerResponse, ratingResponse } from "@/schemas/questions";

export function registerAnswerRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.submitAnswer.method,
    url: ROUTES.submitAnswer.path,
    schema: {
      description: "Sana atanmış bir soruya cevap gönderir.",
      body: submitAnswerInput,
      response: { 201: answerResponse },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      return reply.code(201).send(await runIdempotent(core, request, reply, session.user.id, () => submitAnswer(core, session.user.id, request.body)));
    },
  });

  app.route({
    method: ROUTES.rateAnswer.method,
    url: ROUTES.rateAnswer.path,
    schema: {
      description: "Sorduğun sorunun cevabını değerlendirir ve güncel Lokal Skoru döndürür.",
      params: z.object({ id: rateAnswerInput.shape.answerId }),
      body: rateAnswerInput.omit({ answerId: true }),
      response: { 200: z.object({ rating: ratingResponse, localScore: z.number().int().min(0).max(100).nullable() }) },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      return runIdempotent(core, request, reply, session.user.id, () => rateAnswer(core, session.user, { ...request.body, answerId: request.params.id }));
    },
  });

  app.route({
    method: ROUTES.likeAnswer.method,
    url: ROUTES.likeAnswer.path,
    schema: {
      description: "Görme yetkin olan bir cevabı beğenir. Kullanıcı başına bir beğeni sayılır.",
      params: z.object({ id: z.string().min(1) }),
      response: { 200: answerLikesResponse },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      return runIdempotent(core, request, reply, session.user.id, () => likeAnswer(core, session.user.id, request.params.id));
    },
  });

  app.route({
    method: ROUTES.updateAnswer.method,
    url: ROUTES.updateAnswer.path,
    schema: {
      description: "Yazdığın bir cevabın metnini veya arşiv durumunu değiştirir ve güncel cevabı döndürür.",
      params: z.object({ id: z.string().min(1) }),
      body: answerPatch,
      response: { 200: answerResponse },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      return reply.code(200).send(await runIdempotent(core, request, reply, session.user.id, () => updateAnswer(core, session.user.id, request.params.id, request.body)));
    },
  });
}
