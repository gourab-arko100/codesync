ALTER TABLE "review_threads" ADD COLUMN "apply_by" text;--> statement-breakpoint
ALTER TABLE "review_threads" ADD COLUMN "apply_hash" text;--> statement-breakpoint
ALTER TABLE "review_threads" ADD COLUMN "apply_offset" integer;--> statement-breakpoint
ALTER TABLE "review_threads" ADD COLUMN "apply_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "review_threads" ADD CONSTRAINT "review_threads_apply_by_users_id_fk" FOREIGN KEY ("apply_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;