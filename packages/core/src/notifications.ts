import { RepoError, channel, decodeNotificationCursor, encodeNotificationCursor, NOTIFICATION_PAGE_SIZE, type Id, type NotificationPage } from "@lokale/contracts";
import { notifications, questions, users } from "@lokale/db";
import { DAY } from "@lokale/domain";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { CoreContext } from "./context";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toUser } from "./mappers";
import { withTx } from "./tx";

export async function listNotifications(
  ctx: CoreContext, actorId: Id, { cursor, limit = NOTIFICATION_PAGE_SIZE }: { cursor?: string; limit?: number } = {},
): Promise<NotificationPage> {
  const before = cursor ? decodeNotificationCursor(cursor) : null;
  if (cursor && !before) throw new RepoError("VALIDATION", "Bildirim sayfası işareti geçersiz.");

  return withTx(ctx, async (tx) => {
    const since = new Date(tx.now - tx.cfg.statsWindowDays * DAY);
    const own = eq(notifications.userId, actorId);
    const rows = await tx.db.select({
      notification: {
        id: notifications.id,
        userId: notifications.userId,
        kind: notifications.kind,
        questionId: notifications.questionId,
        questionText: questions.text,
        text: notifications.text,
        read: notifications.read,
        createdAt: notifications.createdAt,
      },
      // PostgreSQL timestamps can carry more precision than a JavaScript Date.
      cursorDate: sql<string>`to_char(${notifications.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      actor: users,
      median: medianForUserSince(since),
    }).from(notifications)
      .innerJoin(questions, eq(notifications.questionId, questions.id))
      .leftJoin(users, eq(notifications.actorId, users.id))
      .where(and(own, before ? sql`(${notifications.createdAt}, ${notifications.id}) < (${before[0]}::timestamptz, ${before[1]})` : undefined))
      .orderBy(sql`${notifications.createdAt} desc nulls last`, sql`${notifications.id} desc nulls last`)
      .limit(limit + 1);
    const unreadCount = await tx.db.$count(notifications, and(own, sql`not ${notifications.read}`));
    const last = rows[limit - 1];
    return {
      items: rows.slice(0, limit).map(({ actor, median, notification }) => ({
        ...notification,
        actor: actor ? toLocalSummary(toUser(actor), roundedMedian(median)) : null,
        createdAt: notification.createdAt.getTime(),
      })),
      nextCursor: rows.length > limit && last ? encodeNotificationCursor(last.cursorDate, last.notification.id) : null,
      unreadCount,
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function markNotificationsRead(ctx: CoreContext, actorId: Id, ids?: Id[]): Promise<void> {
  if (ids?.length === 0) return;
  await withTx(ctx, async (tx) => {
    const result = await tx.db.update(notifications).set({ read: true }).where(and(
      eq(notifications.userId, actorId),
      eq(notifications.read, false),
      ids ? inArray(notifications.id, ids) : undefined,
    ));
    if (result.rowCount) tx.publish(channel.notifications(actorId));
  });
}
