import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { NOTIFICATION_KINDS, ROUTES, notificationQuery, type NotificationListItem } from "@lokale/contracts";
import { listNotifications, markNotificationsRead, type CoreContext } from "@lokale/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";
import { localSummary } from "@/schemas/users";

const notification = z.object({
  id: z.string(),
  userId: z.string(),
  kind: z.enum(NOTIFICATION_KINDS),
  actor: localSummary.nullable(),
  questionId: z.string(),
  questionText: z.string().nullable(),
  text: z.string(),
  read: z.boolean(),
  createdAt: z.number().int(),
}) satisfies z.ZodType<NotificationListItem>;

export function registerNotificationRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.listNotifications.method,
    url: ROUTES.listNotifications.path,
    schema: {
      description: "Bildirimlerini en yeniden en eskiye sayfalar. Eski bildirimler için nextCursor değerini gönder.",
      querystring: notificationQuery,
      response: { 200: z.object({ items: z.array(notification), nextCursor: z.string().nullable(), unreadCount: z.number().int() }) },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      reply.header("Cache-Control", "no-store");
      return listNotifications(core, session.user.id, request.query);
    },
  });

  app.route({
    method: ROUTES.markNotificationsRead.method,
    url: ROUTES.markNotificationsRead.path,
    schema: {
      description: "Seçili bildirimleri okundu olarak işaretler. Tüm bildirimlerini işaretlemek için boş bir nesne gönder.",
      body: z.object({ ids: z.array(z.string().min(1)).optional() }),
      response: { 204: z.null().describe("Bildirimler okundu olarak işaretlendi.") },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      await markNotificationsRead(core, session.user.id, request.body.ids);
      return reply.code(204).send(null);
    },
  });
}
