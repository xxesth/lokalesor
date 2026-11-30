import { RepoError, channel, type BlockedUser, type Id } from "@lokale/contracts";
import { blocks, users } from "@lokale/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { CoreContext } from "./context";
import { withTx, type Tx } from "./tx";

export async function listBlocked(ctx: CoreContext, actorId: Id): Promise<BlockedUser[]> {
  const rows = await ctx.db.select({
    user: { id: users.id, name: users.name, color: users.color, avatarUrl: users.image },
    blockedAt: blocks.createdAt,
  }).from(blocks).innerJoin(users, eq(users.id, blocks.blockedId))
    .where(eq(blocks.blockerId, actorId)).orderBy(desc(blocks.createdAt), desc(blocks.blockedId));
  return rows.map(({ user, blockedAt }) => ({ user, blockedAt: blockedAt.getTime() }));
}

function blockParticipants(tx: Tx, actorId: Id, userId: Id) {
  return tx.db.select({ id: users.id, homeCity: users.homeCity }).from(users)
    .where(inArray(users.id, [actorId, userId]));
}

export async function blockUser(ctx: CoreContext, actorId: Id, userId: Id): Promise<void> {
  if (actorId === userId) throw new RepoError("VALIDATION", "Kendini engelleyemezsin.");

  await withTx(ctx, async (tx) => {
    const participants = await blockParticipants(tx, actorId, userId);
    if (!participants.some(({ id }) => id === userId)) throw new RepoError("NOT_FOUND", "Kullanıcı bulunamadı.");
    const [created] = await tx.db.insert(blocks).values({
      blockerId: actorId, blockedId: userId, createdAt: new Date(tx.now),
    }).onConflictDoNothing({ target: [blocks.blockerId, blocks.blockedId] }).returning({ id: blocks.blockedId });
    if (created) {
      for (const { homeCity } of participants) tx.publish(channel.pool(homeCity));
    }
  });
}

export async function unblockUser(ctx: CoreContext, actorId: Id, userId: Id): Promise<void> {
  await withTx(ctx, async (tx) => {
    const [deleted] = await tx.db.delete(blocks)
      .where(and(eq(blocks.blockerId, actorId), eq(blocks.blockedId, userId))).returning({ id: blocks.blockedId });
    if (deleted) {
      for (const { homeCity } of await blockParticipants(tx, actorId, userId)) tx.publish(channel.pool(homeCity));
    }
  });
}
