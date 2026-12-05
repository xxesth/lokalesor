import { channel, RepoError, type CityId, type Id, type LocalProfile, type LocalSummary, type SettingsPatch, type User } from "@lokale/contracts";
import { users } from "@lokale/db";
import { DAY, localScoreFromRatings } from "@lokale/domain";
import { and, asc, eq, gt, isNotNull, notInArray } from "drizzle-orm";
import { canReceiveQuestions } from "./account-profile";
import { readLocalAnswers } from "./archive";
import { blockedWith } from "./assignments";
import type { CoreContext } from "./context";
import { assignedTodayForUser } from "./local-day";
import { readLocalProgress } from "./local-progress";
import { readLocalRatingCounts, readLocalResponseRate } from "./local-stats";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toUser } from "./mappers";
import { findSessionUser } from "./sessions";
import { withTx } from "./tx";

export function getLocalProfile(ctx: CoreContext, localId: Id, viewerId?: Id): Promise<LocalProfile> {
  return withTx(ctx, async (tx) => {
    const since = new Date(tx.now - tx.cfg.statsWindowDays * DAY);
    const [row] = await tx.db.select({ user: users, median: medianForUserSince(since) })
      .from(users).where(and(eq(users.id, localId), canReceiveQuestions(tx.db)));
    if (!row) throw new RepoError("NOT_FOUND", "Lokal bulunamadı.");

    const medianResponseMinutes = roundedMedian(row.median);
    const local = toLocalSummary(toUser(row.user), medianResponseMinutes);
    const responseRate = await readLocalResponseRate(tx.db, localId, since, tx.cfg.responseRateWindowHours);
    const { answered, rated, useful } = await readLocalRatingCounts(tx.db, localId);
    return {
      ...local,
      topics: row.user.interests,
      progress: await readLocalProgress(tx.db, localId),
      stats: {
        userId: localId, medianResponseMinutes, responseRate,
        localScore: localScoreFromRatings(useful, rated), answeredCount: answered, ratedCount: rated,
      },
      recentAnswers: await readLocalAnswers(tx.db, local, viewerId),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export function listAvailableLocals(ctx: CoreContext, actorId: Id, city: CityId): Promise<LocalSummary[]> {
  return withTx(ctx, async (tx) => {
    const excluded = [actorId, ...await blockedWith(tx, actorId)];
    const since = new Date(tx.now - tx.cfg.statsWindowDays * DAY);
    const candidates = tx.db.select({
      id: users.id, name: users.name, color: users.color, avatarUrl: users.image, homeCity: users.homeCity,
      homeDistrict: users.homeDistrict, verified: users.verified, median: medianForUserSince(since).as("median"),
    }).from(users).where(and(
      eq(users.homeCity, city), notInArray(users.id, excluded), canReceiveQuestions(tx.db),
      gt(users.dailyLimit, assignedTodayForUser(tx.now, tx.tz)),
    )).as("candidates");

    const available = await tx.db.select().from(candidates).where(isNotNull(candidates.median))
      .orderBy(asc(candidates.median), asc(candidates.id)).limit(5);
    return available.map(({ median, ...local }) => ({ ...local, medianResponseMinutes: roundedMedian(median) }));
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function updateSettings(ctx: CoreContext, actorId: Id, patch: SettingsPatch): Promise<User> {
  const { dailyLimit, homeDistrict, interests, name, color } = patch;
  if ([dailyLimit, homeDistrict, interests, name, color].every((value) => value === undefined)) {
    const user = await findSessionUser(ctx.db, actorId);
    if (!user) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
    return user;
  }

  return withTx(ctx, async (tx) => {
    const [updated] = await tx.db.update(users).set({
      dailyLimit, homeDistrict, interests, name, color, updatedAt: new Date(tx.now),
    }).where(eq(users.id, actorId)).returning();
    if (!updated) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
    tx.publish(channel.inbox(actorId));
    return toUser(updated);
  });
}
