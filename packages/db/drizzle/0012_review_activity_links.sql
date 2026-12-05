ALTER TABLE "activity" ADD COLUMN "review" uuid;--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "debugging" uuid;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "review" uuid;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "discussion" uuid;