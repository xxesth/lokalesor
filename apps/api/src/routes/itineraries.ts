import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { ROUTES, itineraryInput, itineraryQuery, listPageResponse, type Itinerary } from "@lokale/contracts";
import { createItinerary, deleteItinerary, listItineraries, updateItinerary, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { runIdempotent } from "@/plugins/idempotency";
import type { createSessionReader } from "@/plugins/session";
import { localSummary } from "@/schemas/users";

const itinerary = z.object({
  id: z.string(),
  author: localSummary.pick({ id: true, name: true, color: true, avatarUrl: true }),
  city: z.string(),
  title: z.string(),
  text: z.string(),
  createdAt: z.number().int(),
}) satisfies z.ZodType<Itinerary>;
const idParams = z.object({ id: z.string().min(1) });

export function registerItineraryRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listItineraries.method,
    url: ROUTES.listItineraries.path,
    schema: {
      description: "Şehre veya yazan lokale göre yayımlanmış rotaları listeler.",
      querystring: itineraryQuery,
      response: { 200: listPageResponse(itinerary) },
    },
    async handler(request) {
      await auth.require(request);
      return listItineraries(core, request.query);
    },
  });
  app.route({
    method: ROUTES.createItinerary.method,
    url: ROUTES.createItinerary.path,
    schema: {
      description: "Lokal olarak yaşadığın şehir için bir rota yayımlar.",
      body: itineraryInput,
      response: { 201: idParams },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      const result = await runIdempotent(core, request, reply, session.user.id, () => createItinerary(core, session, request.body));
      return reply.code(201).send(result);
    },
  });
  app.route({
    method: ROUTES.updateItinerary.method,
    url: ROUTES.updateItinerary.path,
    schema: { params: idParams, body: itineraryInput, response: { 204: z.null() } },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await runIdempotent(core, request, reply, session.user.id, () => updateItinerary(core, session.user.id, request.params.id, request.body));
      return reply.code(204).send(null);
    },
  });
  app.route({
    method: ROUTES.deleteItinerary.method,
    url: ROUTES.deleteItinerary.path,
    schema: { params: idParams, response: { 204: z.null() } },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await runIdempotent(core, request, reply, session.user.id, () => deleteItinerary(core, session.user.id, request.params.id));
      return reply.code(204).send(null);
    },
  });
}
