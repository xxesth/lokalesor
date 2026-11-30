import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, answerPatch, rateAnswerInput, submitAnswerInput } from "@lokale/contracts";
import { AnswerEditingUnavailable, rateAnswer, submitAnswer, updateAnswer, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { answerResponse, ratingResponse } from "@/schemas/questions";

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
      return reply.code(201).send(await submitAnswer(core, session.user.id, request.body));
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
    async handler(request) {
      const { session } = await auth.require(request);
      return rateAnswer(core, session.user, { ...request.body, answerId: request.params.id });
    },
  });

  app.route({
    method: ROUTES.updateAnswer.method,
    url: ROUTES.updateAnswer.path,
    schema: {
      description: "Yazdığın bir cevabın metnini veya arşiv durumunu değiştirir ve güncel cevabı döndürür.",
      params: z.object({ id: z.string().min(1) }),
      body: answerPatch,
      response: {
        200: answerResponse,
        503: z.object({ code: z.literal("ANSWER_EDITING_UNAVAILABLE"), message: z.string() }),
      },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      try {
        const answer = await updateAnswer(core, session.user.id, request.params.id, request.body);
        return reply.code(200).send(answer);
      } catch (error) {
        if (!(error instanceof AnswerEditingUnavailable)) throw error;
        return reply.code(503).send({ code: "ANSWER_EDITING_UNAVAILABLE", message: error.message });
      }
    },
  });
}
