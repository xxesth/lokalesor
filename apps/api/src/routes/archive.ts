import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { BUDGETS, ROUTES, TOPICS, type ArchivedAnswer } from "@lokale/contracts";
import { listMyArchive, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { answerResponse } from "@/schemas/questions";
import { localSummary } from "@/schemas/users";

const archivedAnswer = z.object({
  questionId: z.string(),
  questionText: z.string(),
  topic: z.enum(TOPICS),
  budget: z.enum(BUDGETS),
  district: z.string().nullable(),
  answer: answerResponse,
  local: localSummary,
  usefulCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<ArchivedAnswer>;

export function registerArchiveRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listMyArchive.method,
    url: ROUTES.listMyArchive.path,
    schema: {
      description: "Lists the signed-in user's answers, including their archive status, newest first.",
      response: { 200: z.array(archivedAnswer) },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return listMyArchive(core, session.user.id);
    },
  });
}
