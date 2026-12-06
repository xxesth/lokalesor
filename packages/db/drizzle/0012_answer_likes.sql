CREATE TABLE "answer_likes" (
	"answer_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "answer_likes_answer_id_user_id_pk" PRIMARY KEY("answer_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "answer_likes" ADD CONSTRAINT "answer_likes_answer_id_answers_id_fk" FOREIGN KEY ("answer_id") REFERENCES "public"."answers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "answer_likes" ADD CONSTRAINT "answer_likes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "answer_likes_user_idx" ON "answer_likes" USING btree ("user_id");