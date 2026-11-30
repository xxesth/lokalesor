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
      description: "Cevaplarını arşiv durumlarıyla birlikte en yeniden en eskiye listeler.",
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
      description: "Seçtiğin şehirde benzer sorulara verilmiş en fazla üç arşiv cevabı getirir.",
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
      description: "Arşivdeki cevapları faydalı oy sayısına göre sıralar. Sonraki sayfa için nextCursor değerini gönder.",
      querystring: popularQuery,
      response: { 200: z.object({ items: z.array(archivedAnswer), nextCursor: z.string().nullable() }) },
    },
    async handler(request) {
      await auth.require(request);
      return listPopular(core, request.query);
    },
  });
}
