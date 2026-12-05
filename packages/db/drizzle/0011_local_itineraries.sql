CREATE TABLE "itineraries" (
	"id" text PRIMARY KEY NOT NULL,
	"author_id" text NOT NULL,
	"city" text NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "itineraries" ADD CONSTRAINT "itineraries_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "itineraries_author_created_idx" ON "itineraries" USING btree ("author_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "itineraries_city_created_idx" ON "itineraries" USING btree ("city","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);