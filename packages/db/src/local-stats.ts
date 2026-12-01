import { sql } from "drizzle-orm";
import { doublePrecision, pgMaterializedView, text } from "drizzle-orm/pg-core";
import { assignments, users } from "./schema";

// The snapshot uses the 30-day and 24-hour windows defined in the brief.
export const localStats = pgMaterializedView("local_stats", {
  localId: text("local_id").notNull(),
  medianResponseMinutes: doublePrecision("median_response_minutes"),
  responseRate: doublePrecision("response_rate"),
}).as(sql`
  select
    ${users.id} as local_id,
    stats.median_response_minutes,
    stats.response_rate
  from ${users}
  left join (
    select
      ${assignments.localId} as local_id,
      percentile_cont(0.5) within group (
        order by extract(epoch from (${assignments.resolvedAt} - ${assignments.assignedAt})) / 60
      ) filter (where ${assignments.status} = 'answered') as median_response_minutes,
      count(*) filter (
        where ${assignments.status} = 'answered'
          and ${assignments.resolvedAt} - ${assignments.assignedAt} <= interval '24 hours'
      )::double precision / count(*) as response_rate
    from ${assignments}
    where ${assignments.assignedAt} >= statement_timestamp() - interval '720 hours'
      and ${assignments.assignedAt} <= statement_timestamp()
      and ${assignments.status} <> 'pending'
    group by ${assignments.localId}
  ) stats on stats.local_id = ${users.id}
`);
