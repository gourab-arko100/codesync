CREATE TABLE "classroom_feedback_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt" uuid NOT NULL,
	"actor" text NOT NULL,
	"recipient" text,
	"kind" text NOT NULL,
	"path" text,
	"line" integer,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "classroom_feedback_notes" ADD CONSTRAINT "classroom_feedback_notes_attempt_classroom_attempts_id_fk" FOREIGN KEY ("attempt") REFERENCES "public"."classroom_attempts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_feedback_notes" ADD CONSTRAINT "classroom_feedback_notes_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_feedback_notes" ADD CONSTRAINT "classroom_feedback_notes_recipient_users_id_fk" FOREIGN KEY ("recipient") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "classroom_feedback_notes_attempt_created_at_index" ON "classroom_feedback_notes" USING btree ("attempt","created_at");--> statement-breakpoint
CREATE INDEX "classroom_feedback_notes_recipient_index" ON "classroom_feedback_notes" USING btree ("recipient");