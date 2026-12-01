ALTER TABLE "users" ADD COLUMN "assigned_today" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "assigned_day" date;--> statement-breakpoint
-- Mevcut veride sayaçları bugünkü atamalardan doldur (varsayılan saat dilimi: LOKALE_TZ = Europe/Istanbul).
UPDATE "users" u SET
  "assigned_day" = (now() AT TIME ZONE 'Europe/Istanbul')::date,
  "assigned_today" = (
    SELECT count(*) FROM "assignments" a
    WHERE a."local_id" = u."id"
      AND a."assigned_at" >= (date_trunc('day', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul')
  );
