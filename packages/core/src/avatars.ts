import { RepoError, type AvatarResponse, type Id } from "@lokale/contracts";
import { users } from "@lokale/db";
import { eq } from "drizzle-orm";
import type { CoreContext } from "./context";
import { withTx } from "./tx";

export interface AvatarStorage {
  put(userId: Id, image: Uint8Array): Promise<string>;
  remove(userId: Id, url: string): Promise<void>;
}

async function saveAvatar(ctx: CoreContext, actorId: Id, avatarUrl: string | null): Promise<string | null> {
  return withTx(ctx, async (tx) => {
    const [user] = await tx.db.select({ image: users.image }).from(users).where(eq(users.id, actorId)).for("update");
    if (!user) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
    if (user.image !== avatarUrl) {
      await tx.db.update(users).set({ image: avatarUrl, updatedAt: new Date(tx.now) }).where(eq(users.id, actorId));
    }
    return user.image;
  });
}

export async function removeAvatarObject(ctx: CoreContext, storage: AvatarStorage, actorId: Id, url: string): Promise<void> {
  await storage.remove(actorId, url).catch((err: unknown) => {
    ctx.log.warn({ err, actorId }, "Could not remove the avatar object.");
  });
}

export async function uploadAvatar(ctx: CoreContext, storage: AvatarStorage, actorId: Id, image: Uint8Array): Promise<AvatarResponse> {
  const avatarUrl = await storage.put(actorId, image);
  let previous: string | null;
  try {
    previous = await saveAvatar(ctx, actorId, avatarUrl);
  } catch (error) {
    // Confirm the write did not commit before deleting the uploaded object.
    try {
      const [user] = await ctx.db.select({ image: users.image }).from(users).where(eq(users.id, actorId));
      if (user?.image !== avatarUrl) await removeAvatarObject(ctx, storage, actorId, avatarUrl);
    } catch (err) {
      ctx.log.warn({ err, actorId }, "Could not verify the avatar write after an error.");
    }
    throw error;
  }
  if (previous && previous !== avatarUrl) await removeAvatarObject(ctx, storage, actorId, previous);
  return { avatarUrl };
}

export async function removeAvatar(ctx: CoreContext, storage: AvatarStorage, actorId: Id): Promise<void> {
  const previous = await saveAvatar(ctx, actorId, null);
  if (previous) await removeAvatarObject(ctx, storage, actorId, previous);
}
