import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { NOTIFICATION_KINDS, ROUTES, type Notification } from "@lokale/contracts";
import { listNotifications, markNotificationsRead, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { localSummary } from "@/schemas/questions";

const notification = z.object({
  id: z.string(),
  userId: z.string(),
  kind: z.enum(NOTIFICATION_KINDS),
  actor: localSummary.nullable(),
  questionId: z.string(),
  text: z.string(),
  read: z.boolean(),
  createdAt: z.number().int(),
}) satisfies z.ZodType<Notification>;

export function registerNotificationRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listNotifications.method,
    url: ROUTES.listNotifications.path,
    schema: {
      description: "Lists the signed-in user's notifications, newest first.",
      response: { 200: z.array(notification) },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      reply.header("Cache-Control", "no-store");
      return listNotifications(core, session.user.id);
    },
  });

  app.route({
    method: ROUTES.markNotificationsRead.method,
    url: ROUTES.markNotificationsRead.path,
    schema: {
      description: "Marks the specified notifications as read. Send an empty object to mark all of your notifications as read.",
      body: z.object({ ids: z.array(z.string().min(1)).optional() }),
      response: { 204: z.null().describe("Notifications marked as read.") },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await markNotificationsRead(core, session.user.id, request.body.ids);
      return reply.code(204).send(null);
    },
  });
}
