import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import {
  ASSIGNMENT_STATUSES, BUDGETS, PERSON_COLORS, QUESTION_STATUSES, ROUTES, TOPICS,
  askQuestionInput, type QuestionSummary,
} from "@lokale/contracts";
import { askQuestion, listMyQuestions, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";

const questionSummary = z.object({
  question: z.object({
    id: z.string(),
    touristId: z.string(),
    city: z.string(),
    district: z.string().nullable(),
    text: z.string(),
    topic: z.enum(TOPICS),
    budget: z.enum(BUDGETS),
    status: z.enum(QUESTION_STATUSES),
    attemptCount: z.number().int(),
    currentAssignmentId: z.string().nullable(),
    createdAt: z.number().int(),
  }),
  currentAssignment: z.object({
    id: z.string(),
    questionId: z.string(),
    localId: z.string(),
    attempt: z.number().int(),
    assignedAt: z.number().int(),
    deadline: z.number().int(),
    status: z.enum(ASSIGNMENT_STATUSES),
    resolvedAt: z.number().int().nullable(),
    local: z.object({
      id: z.string(),
      name: z.string(),
      color: z.enum(PERSON_COLORS),
      avatarUrl: z.string().nullable(),
      homeCity: z.string(),
      homeDistrict: z.string().nullable(),
      verified: z.boolean(),
      medianResponseMinutes: z.number().int().nullable(),
    }),
  }).nullable(),
}) satisfies z.ZodType<QuestionSummary>;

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
}
