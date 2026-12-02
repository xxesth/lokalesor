DROP INDEX "answers_local_idx";--> statement-breakpoint
DROP INDEX "questions_tourist_idx";--> statement-breakpoint
DROP INDEX "questions_pool_idx";--> statement-breakpoint
CREATE INDEX "blocks_blocker_created_idx" ON "blocks" USING btree ("blocker_id","created_at" DESC NULLS LAST,"blocked_id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "answers_local_idx" ON "answers" USING btree ("local_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "questions_tourist_idx" ON "questions" USING btree ("tourist_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "questions_pool_idx" ON "questions" USING btree ("city",coalesce("pooled_at", "created_at"),"id") WHERE "questions"."status" = 'open_pool';