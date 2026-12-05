CREATE TABLE "assignment_team_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment" uuid NOT NULL,
	"team" uuid NOT NULL,
	"recipient" text NOT NULL,
	"sender" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignment_team_invites_team_recipient_unique" UNIQUE("team","recipient")
);
--> statement-breakpoint
ALTER TABLE "assignment_team_invites" ADD CONSTRAINT "assignment_team_invites_assignment_classroom_assignments_id_fk" FOREIGN KEY ("assignment") REFERENCES "public"."classroom_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_team_invites" ADD CONSTRAINT "assignment_team_invites_team_assignment_teams_id_fk" FOREIGN KEY ("team") REFERENCES "public"."assignment_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_team_invites" ADD CONSTRAINT "assignment_team_invites_recipient_users_id_fk" FOREIGN KEY ("recipient") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_team_invites" ADD CONSTRAINT "assignment_team_invites_sender_users_id_fk" FOREIGN KEY ("sender") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assignment_team_invites_assignment_recipient_index" ON "assignment_team_invites" USING btree ("assignment","recipient");