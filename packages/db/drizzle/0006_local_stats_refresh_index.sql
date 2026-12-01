-- Concurrent refresh requires a unique index that covers every row.
CREATE UNIQUE INDEX "local_stats_local_id_uq" ON "public"."local_stats" ("local_id");
