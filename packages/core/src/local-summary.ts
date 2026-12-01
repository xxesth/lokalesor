import type { LocalSummary, User } from "@lokale/contracts";
import { sql } from "drizzle-orm";

// Qualify the outer column so PostgreSQL resolves it against the users table.
export function medianForUserSince(since: Date) {
  return sql<number | null>`(select percentile_cont(0.5) within group
    (order by extract(epoch from (a.resolved_at - a.assigned_at)) / 60)
    from assignments a where a.local_id = users.id and a.status = 'answered' and a.assigned_at >= ${since})`;
}

export function roundedMedian(median: number | null): number | null {
  return median === null ? null : Math.round(Number(median));
}

export function toLocalSummary(user: User, medianResponseMinutes: number | null): LocalSummary {
  return {
    id: user.id, name: user.name, color: user.color, avatarUrl: user.avatarUrl,
    homeCity: user.homeCity, homeDistrict: user.homeDistrict, verified: user.verified, medianResponseMinutes,
  };
}
