import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { PERSON_COLORS, ROUTES, blockUserInput, listPageQuery, listPageResponse, type BlockedUser } from "@lokale/contracts";
import { blockUser, listBlocked, pageBlocked, unblockUser, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";

const blockedUser = z.object({
  user: z.object({ id: z.string(), name: z.string(), color: z.enum(PERSON_COLORS), avatarUrl: z.string().nullable() }),
  blockedAt: z.number().int(),
}) satisfies z.ZodType<BlockedUser>;
const noContent = z.null().describe("Engelleme tercihi kaydedildi.");

export function registerBlockRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listBlocked.method,
    url: ROUTES.listBlocked.path,
    schema: {
      description: "Engellediğin kullanıcıları listeler.",
      querystring: listPageQuery,
      response: { 200: z.union([listPageResponse(blockedUser), z.array(blockedUser)]) },
    },
    async handler(request) {
      const { session } = await auth.require(request);
      if (Object.keys(request.query).length) return pageBlocked(core, session.user.id, request.query);
      return listBlocked(core, session.user.id);
    },
  });
  app.route({
    method: ROUTES.blockUser.method,
    url: ROUTES.blockUser.path,
    schema: {
      description: "Bir kullanıcıyla gelecekteki eşleşmeleri ve açık havuz etkileşimlerini engeller.",
      body: blockUserInput,
      response: { 204: noContent },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await blockUser(core, session.user.id, request.body.userId);
      return reply.code(204).send(null);
    },
  });
  app.route({
    method: ROUTES.unblockUser.method,
    url: ROUTES.unblockUser.path,
    schema: {
      description: "Engellediğin bir kullanıcının engelini kaldırır.",
      params: blockUserInput,
      response: { 204: noContent },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await unblockUser(core, session.user.id, request.params.userId);
      return reply.code(204).send(null);
    },
  });
}
