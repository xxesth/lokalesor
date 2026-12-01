CREATE MATERIALIZED VIEW "public"."local_stats" AS (
  select
    "users"."id" as local_id,
    stats.median_response_minutes,
    stats.response_rate
  from "users"
  left join (
    select
      "assignments"."local_id" as local_id,
      percentile_cont(0.5) within group (
        order by extract(epoch from ("assignments"."resolved_at" - "assignments"."assigned_at")) / 60
      ) filter (where "assignments"."status" = 'answered') as median_response_minutes,
      count(*) filter (
        where "assignments"."status" = 'answered'
          and "assignments"."resolved_at" - "assignments"."assigned_at" <= interval '24 hours'
      )::double precision / count(*) as response_rate
    from "assignments"
    where "assignments"."assigned_at" >= statement_timestamp() - interval '720 hours'
      and "assignments"."assigned_at" <= statement_timestamp()
      and "assignments"."status" <> 'pending'
    group by "assignments"."local_id"
  ) stats on stats.local_id = "users"."id"
);