import { channel, type Id, type Notification } from "@lokale/contracts";
import { notifications, users } from "@lokale/db";
import { DAY } from "@lokale/domain";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { CoreContext } from "./context";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toUser } from "./mappers";
import { withTx } from "./tx";

export async function listNotifications(ctx: CoreContext, actorId: Id): Promise<Notification[]> {
  const { now, cfg } = await ctx.runtime.load();
  const since = new Date(now - cfg.statsWindowDays * DAY);
  const rows = await ctx.db.select({
    id: notifications.id,
    userId: notifications.userId,
    kind: notifications.kind,
    questionId: notifications.questionId,
    text: notifications.text,
    read: notifications.read,
    createdAt: notifications.createdAt,
    actor: users,
    median: medianForUserSince(since),
  }).from(notifications)
    .leftJoin(users, eq(notifications.actorId, users.id))
    .where(eq(notifications.userId, actorId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id));

  return rows.map(({ actor, median, createdAt, ...notification }) => ({
    ...notification,
    actor: actor ? toLocalSummary(toUser(actor), roundedMedian(median)) : null,
    createdAt: createdAt.getTime(),
  }));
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
