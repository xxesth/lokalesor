import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ASSIGNMENT_STATUSES, RepoError } from "@lokale/contracts";
import { configureDev, DevClockUnavailable, findDemoUser, getDevState, resetDevDemo, type AvatarStorage, type Core } from "@lokale/core";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";

const action = z.union([
  z.strictObject({ reassignAfterMinutes: z.number().int().positive() }),
  z.strictObject({ advanceMs: z.number().int().positive() }),
  z.strictObject({ runScheduler: z.literal(true) }),
]);
const state = z.object({
  now: z.number().int(),
  offsetMs: z.number().int(),
  reassignAfterMinutes: z.number().int().positive(),
  assignments: z.array(z.object({
    id: z.string(), questionText: z.string(), localName: z.string(), attempt: z.number().int(),
    status: z.enum(ASSIGNMENT_STATUSES), deadline: z.number().int(),
  })),
});
const responses = {
  204: z.null().describe("Demo işlemi tamamlandı."),
  503: z.object({ code: z.literal("DEV_CLOCK_UNAVAILABLE"), message: z.string() }),
};

export function registerDevRoutes(instance: FastifyInstance, core: Core, auth: ReturnType<typeof createSessionReader>, storage?: AvatarStorage): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();

  async function requireDemoSession(request: FastifyRequest) {
    const { session } = await auth.require(request);
    if (!await findDemoUser(core.ctx.db, session.user.id)) {
      throw new RepoError("FORBIDDEN", "Geliştirici araçları sadece demo hesaplarına açık.");
    }
  }

  async function run(reply: FastifyReply, operation: () => Promise<void>) {
    try {
      await operation();
      return reply.code(204).send(null);
    } catch (error) {
      if (!(error instanceof DevClockUnavailable)) throw error;
      return reply.code(503).send({ code: "DEV_CLOCK_UNAVAILABLE", message: error.message });
    }
  }

  app.get("/api/dev/state", {
    schema: { description: "Demo saatini, atama süresini ve son atamaları gösterir.", response: { 200: state } },
    preHandler: requireDemoSession,
  }, () => getDevState(core.ctx));

  app.get("/api/dev/clock", {
    schema: { description: "Ekrandaki sayaçları demo saatiyle eşitler.", response: { 200: z.object({ offsetMs: z.number().int() }) } },
    preHandler: requireDemoSession,
  }, async () => ({ offsetMs: (await core.ctx.runtime.load()).offsetMs ?? 0 }));

  app.post("/api/dev/config", {
    schema: { description: "Atama süresini ayarlar, demo saatini ileri alır veya süresi dolan atamaları işler.", body: action, response: responses },
    preHandler: requireDemoSession,
  }, (request, reply) => run(reply, () => configureDev(core, request.body)));

  app.post("/api/dev/reset", {
    schema: { description: "Demo verilerini ve demo saati ayarlarını sıfırlar.", response: responses },
    preHandler: requireDemoSession,
  }, (_request, reply) => run(reply, () => resetDevDemo(core, storage)));
}
