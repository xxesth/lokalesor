import { RepoError, channel } from "@lokale/contracts";
import { assignments, blocks, idempotencyKeys, questions, reports, users } from "@lokale/db";
import { and, desc, eq, gte, inArray, not, or, sql } from "drizzle-orm";
import { sweepExpired } from "./assignments";
import { removeAvatarObject, type AvatarStorage } from "./avatars";
import type { CoreContext } from "./context";
import { EFFECT_TIMEOUT_MS, withTimeout } from "./create-core";
import type { Redis } from "./infra/redis";
import { localDayStart } from "./local-day";
import { advanceDevClock, resetDevOverrides, setDevReassignAfterMinutes } from "./runtime";
import { demoAccountFilter, isDemoAccount, seedDemoUsers } from "./sessions";
import { withTx } from "./tx";

export class DevClockUnavailable extends Error {
  constructor() {
    super("Demo saati için Redis'e ulaşılamıyor.");
  }
}

export async function getDevState(ctx: CoreContext) {
  const { now, offsetMs = 0, tz, cfg } = await ctx.runtime.load();
  const demoIds = ctx.db.select({ id: users.id }).from(users).where(demoAccountFilter());
  const rows = await ctx.db.select({
    id: assignments.id, questionText: questions.text, localName: users.name,
    attempt: assignments.attempt, status: assignments.status, deadline: assignments.deadline,
  }).from(assignments)
    .innerJoin(questions, eq(questions.id, assignments.questionId))
    .innerJoin(users, eq(users.id, assignments.localId))
    .where(and(
      demoAccountFilter(), inArray(questions.touristId, demoIds),
      or(gte(assignments.assignedAt, localDayStart(now, tz)), eq(assignments.status, "pending")),
    ))
    .orderBy(desc(assignments.assignedAt), desc(assignments.id)).limit(20);
  return {
    now, offsetMs, reassignAfterMinutes: cfg.reassignAfterMinutes,
    assignments: rows.map(({ deadline, ...row }) => ({ ...row, deadline: deadline.getTime() })),
  };
}

export type DevAction = { reassignAfterMinutes: number } | { advanceMs: number } | { runScheduler: true };
type DevCore = { ctx: CoreContext; redis: Pick<Redis, "status" | "hset" | "hincrby" | "del"> | null };

async function updateClock(run: () => Promise<void>) {
  try {
    await withTimeout(run(), EFFECT_TIMEOUT_MS, "Demo saati");
  } catch {
    throw new DevClockUnavailable();
  }
}

export async function configureDev({ ctx, redis }: DevCore, action: DevAction): Promise<void> {
  const [other] = await ctx.db.select({ id: users.id }).from(users).where(not(demoAccountFilter())).limit(1);
  if (other) throw new RepoError("FORBIDDEN", "Demo kontrolleri yalnızca demo hesaplarının bulunduğu veritabanında çalışır.");
  if ("runScheduler" in action) {
    await sweepExpired(ctx);
    return;
  }
  if (redis?.status !== "ready") throw new DevClockUnavailable();
  if ("reassignAfterMinutes" in action) {
    await updateClock(() => setDevReassignAfterMinutes(redis, action.reassignAfterMinutes));
    return;
  }
  await updateClock(() => advanceDevClock(redis, action.advanceMs));
  await sweepExpired(ctx);
}

export async function resetDevDemo({ ctx, redis }: DevCore, storage?: AvatarStorage): Promise<void> {
  const previous = await withTx(ctx, async (tx) => {
    // Keep the user check and data reset in the same transaction and block concurrent account writes.
    await tx.db.execute(sql`lock table ${users} in share row exclusive mode`);
    const accounts = await tx.db.select({ id: users.id, email: users.email, image: users.image, city: users.homeCity }).from(users);
    if (accounts.some(({ id, email }) => !isDemoAccount(id, email))) {
      throw new RepoError("FORBIDDEN", "Demo yalnızca demo hesaplarının bulunduğu veritabanında sıfırlanabilir.");
    }
    if (redis && redis.status !== "ready") throw new DevClockUnavailable();
    const removed = await tx.db.delete(questions).returning({ id: questions.id, city: questions.city });
    await tx.db.delete(blocks);
    await tx.db.delete(reports);
    await tx.db.delete(idempotencyKeys);
    await seedDemoUsers(tx.db, Date.now(), true);
    if (redis) await updateClock(() => resetDevOverrides(redis));

    for (const { id, city } of removed) {
      tx.publish(channel.question(id));
      tx.publish(channel.pool(city));
    }
    for (const { id, city } of accounts) {
      tx.publish(channel.inbox(id));
      tx.publish(channel.notifications(id));
      tx.publish(channel.pool(city));
    }
    return accounts;
  });
  if (storage) {
    await Promise.all(previous.flatMap(({ id, image }) => image ? [removeAvatarObject(ctx, storage, id, image)] : []));
  }
}
