import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, realtimeTokenResponse } from "@lokale/contracts";
import { signRealtimeToken } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";

export function registerRealtimeTokenRoute(instance: FastifyInstance, auth: ReturnType<typeof createSessionReader>, secret?: string): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.realtimeToken.method,
    url: ROUTES.realtimeToken.path,
    schema: {
      description: "Issues a five-minute realtime connection token for the signed-in user.",
      response: {
        200: realtimeTokenResponse,
        503: z.object({ code: z.literal("REALTIME_UNAVAILABLE"), message: z.string() }),
      },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      if (!secret) {
        return reply.code(503).send({ code: "REALTIME_UNAVAILABLE", message: "Realtime token signing is not configured." });
      }
      return reply.code(200).send(await signRealtimeToken(secret, session.user.id));
    },
  });
}
