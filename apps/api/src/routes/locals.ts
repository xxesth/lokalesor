import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { LOCAL_BADGES, ROUTES, TOPICS, type LocalProfile } from "@lokale/contracts";
import { getLocalProfile, listAvailableLocals, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { archivedAnswer } from "@/schemas/archive";
import { localSummary } from "@/schemas/users";

const localProfile = localSummary.extend({
  topics: z.array(z.enum(TOPICS)),
  progress: z.object({
    xp: z.number().int().nonnegative(),
    level: z.number().int().positive(),
    levelXp: z.number().int().nonnegative(),
    xpPerLevel: z.number().int().positive(),
    badges: z.array(z.enum(LOCAL_BADGES)),
  }),
  stats: z.object({
    userId: z.string(),
    medianResponseMinutes: z.number().int().nullable(),
    responseRate: z.number().min(0).max(1).nullable(),
    localScore: z.number().int().min(0).max(100).nullable(),
    answeredCount: z.number().int().nonnegative(),
    ratedCount: z.number().int().nonnegative(),
  }),
  recentAnswers: z.array(archivedAnswer),
}) satisfies z.ZodType<LocalProfile>;

export function registerLocalRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listAvailableLocals.method,
    url: ROUTES.listAvailableLocals.path,
    schema: {
      description: "Seçtiğin şehirde medyan yanıt süresi bilinen ve günlük kapasitesi kalan en fazla beş lokali listeler.",
      querystring: z.object({ city: z.string().min(1) }),
      response: { 200: z.array(localSummary) },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return listAvailableLocals(core, session.user.id, request.query.city);
    },
  });

  app.route({
    method: ROUTES.getLocalProfile.method,
    url: ROUTES.getLocalProfile.path,
    schema: {
      description: "Lokalin profilini, seviyesini, rozetlerini, yanıt istatistiklerini ve son arşiv cevaplarını getirir.",
      params: z.object({ id: z.string().min(1) }),
      response: { 200: localProfile },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      return getLocalProfile(core, request.params.id, session.user.id);
    },
  });
}
