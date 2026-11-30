import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, askQuestionInput } from "@lokale/contracts";
import { askQuestion, getQuestionThread, listMyQuestions, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { questionSummary, questionThread } from "@/schemas/questions";

export function registerQuestionRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();

  app.route({
    method: ROUTES.askQuestion.method,
    url: ROUTES.askQuestion.path,
    schema: {
      description: "Creates a question and assigns it to an available local or places it in the open pool.",
      body: askQuestionInput,
      response: { 201: questionSummary },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      return reply.code(201).send(await askQuestion(core, session.user.id, request.body));
    },
  });

  app.route({
    method: ROUTES.listMyQuestions.method,
    url: ROUTES.listMyQuestions.path,
    schema: {
      description: "Lists questions submitted by the signed-in user, newest first.",
      response: { 200: z.array(questionSummary) },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return listMyQuestions(core, session.user.id);
    },
  });

  app.route({
    method: ROUTES.getQuestionThread.method,
    url: ROUTES.getQuestionThread.path,
    schema: {
      description: "Reads the question, assignment history, and answer for a participant.",
      params: z.object({ id: z.string().min(1) }),
      response: { 200: questionThread },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return getQuestionThread(core, session.user.id, request.params.id);
    },
  });
}
