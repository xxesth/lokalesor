import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, popularQuery, similarQuery } from "@lokale/contracts";
import { findSimilarAnswers, listMyArchive, listPopular, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { archivedAnswer } from "@/schemas/archive";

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
  app.route({
    method: ROUTES.findSimilarAnswers.method,
    url: ROUTES.findSimilarAnswers.path,
    schema: {
      description: "Finds up to three archived answers with similar question text in the requested city.",
      querystring: similarQuery,
      response: { 200: z.array(archivedAnswer) },
    },
    async handler(request) {
      await auth.require(request);
      return findSimilarAnswers(core, request.query);
    },
  });
  app.route({
    method: ROUTES.listPopular.method,
    url: ROUTES.listPopular.path,
    schema: {
      description: "Lists archived answers ranked by useful votes. Pass nextCursor to fetch the next page.",
      querystring: popularQuery,
      response: { 200: z.object({ items: z.array(archivedAnswer), nextCursor: z.string().nullable() }) },
    },
    async handler(request) {
      await auth.require(request);
      return listPopular(core, request.query);
    },
  });
}
