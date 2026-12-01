import { sql } from "drizzle-orm";

export function localDayStart(now: number, tz: string) {
  return sql`(date_trunc('day', ${new Date(now)}::timestamptz AT TIME ZONE ${tz}) AT TIME ZONE ${tz})`;
}

export function assignedTodayForUser(now: number, tz: string) {
  // Qualify the outer user ID so PostgreSQL does not resolve it against assignments.
  return sql<number>`(select count(*)::int from assignments a
    where a.local_id = users.id and a.assigned_at >= ${localDayStart(now, tz)} and a.assigned_at <= ${new Date(now)})`;
}

/** "Bugün"ün yerel tarihi (cfg saat dilimine göre), users.assigned_day ile karşılaştırılır. */
export function localDate(now: number, tz: string) {
  return sql`((${new Date(now)}::timestamptz AT TIME ZONE ${tz})::date)`;
}
