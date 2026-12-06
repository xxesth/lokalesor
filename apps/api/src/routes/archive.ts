import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, listPageQuery, listPageResponse, popularQuery, similarQuery, summaryInput } from "@lokale/contracts";
import { findSimilarAnswers, listMyArchive, listPopular, pageMyArchive, summarizeAnswers, type CoreContext, type RagProviders } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { answerSummary, archivedAnswer, similarAnswers } from "@/schemas/archive";

export function registerArchiveRoutes(
  instance: FastifyInstance,
  core: CoreContext,
  auth: ReturnType<typeof createSessionReader>,
  rag: RagProviders = {},
): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listMyArchive.method,
    url: ROUTES.listMyArchive.path,
    schema: {
      description: "Cevaplarını arşiv durumlarıyla birlikte en yeniden en eskiye listeler.",
      querystring: listPageQuery,
      response: { 200: z.union([listPageResponse(archivedAnswer), z.array(archivedAnswer)]) },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      if (Object.keys(request.query).length) return pageMyArchive(core, session.user.id, request.query);
      return listMyArchive(core, session.user.id);
    },
  });
  app.route({
    method: ROUTES.findSimilarAnswers.method,
    url: ROUTES.findSimilarAnswers.path,
    schema: {
      description: "Seçtiğin şehirde benzer sorulara verilmiş en fazla üç arşiv cevabı ve çok benzer bir soru daha önce cevaplandıysa onu getirir (anlamsal arama; model yoksa tam metin).",
      querystring: similarQuery,
      response: { 200: similarAnswers },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return findSimilarAnswers(core, rag, request.query, session.user.id);
    },
  });
  app.route({
    method: ROUTES.summarizeAnswers.method,
    url: ROUTES.summarizeAnswers.path,
    schema: {
      description: "Benzer cevaplar listesindeki insan cevaplarının otomatik özeti. Her cümle bir kaynağa dayanır. Model kapalıysa, çekindiyse ya da kaynak bulunamazsa 204.",
      body: summaryInput,
      response: { 200: answerSummary, 204: z.null().describe("Özet yok.") },
    },
    async handler(request, reply) {
      await auth.require(request);
      const summary = await summarizeAnswers(core, rag.generator, request.body, rag.cache ?? null);
      return summary ? reply.code(200).send(summary) : reply.code(204).send(null);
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
      const { session } = await auth.require(request);
      return listPopular(core, request.query, session.user.id);
    },
  });
}
