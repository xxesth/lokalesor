import { channel, RepoError, type Id, type SettingsPatch, type User } from "@lokale/contracts";
import { users } from "@lokale/db";
import { eq } from "drizzle-orm";
import type { CoreContext } from "./context";
import { toUser } from "./mappers";
import { findSessionUser } from "./sessions";
import { withTx } from "./tx";

export async function updateSettings(ctx: CoreContext, actorId: Id, patch: SettingsPatch): Promise<User> {
  const { dailyLimit, homeDistrict, interests } = patch;
  if (dailyLimit === undefined && homeDistrict === undefined && interests === undefined) {
    const user = await findSessionUser(ctx.db, actorId);
    if (!user) throw new RepoError("UNAUTHENTICATED", "Sign in to continue.");
    return user;
  }

  return withTx(ctx, async (tx) => {
    const [updated] = await tx.db.update(users).set({
      dailyLimit, homeDistrict, interests, updatedAt: new Date(tx.now),
    }).where(eq(users.id, actorId)).returning();
    if (!updated) throw new RepoError("UNAUTHENTICATED", "Sign in to continue.");
    tx.publish(channel.inbox(actorId));
    return toUser(updated);
  });
}
