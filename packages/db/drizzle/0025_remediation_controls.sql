CREATE TABLE "github_policy" (
	"id" integer PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "github_policy_singleton" CHECK ("github_policy"."id"=1)
);
--> statement-breakpoint
ALTER TABLE "viva_sessions" ADD COLUMN "active_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "viva_sessions" ADD COLUMN "active_millis" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
INSERT INTO github_policy (id, enabled) VALUES (1, true) ON CONFLICT (id) DO NOTHING;
