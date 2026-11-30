import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, rateAnswerInput, submitAnswerInput } from "@lokale/contracts";
import { rateAnswer, setArchived, submitAnswer, type CoreContext } from "@lokale/core";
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
      description: "Submits an answer to a current assignment owned by the signed-in local.",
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
      description: "Rates an answer as the question owner and returns the updated local score.",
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
    method: ROUTES.setArchived.method,
    url: ROUTES.setArchived.path,
    schema: {
      description: "Changes the archive status of an answer written by the signed-in user.",
      params: z.object({ id: z.string().min(1) }),
      body: z.object({ archived: z.boolean() }),
      response: { 204: z.null().describe("Archive status saved.") },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await setArchived(core, session.user.id, request.params.id, request.body.archived);
      return reply.code(204).send(null);
    },
  });
}
