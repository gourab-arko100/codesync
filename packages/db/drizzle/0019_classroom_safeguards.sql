CREATE TABLE "classroom_individual_grades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt" uuid NOT NULL,
	"student" text NOT NULL,
	"actor" text NOT NULL,
	"total" integer NOT NULL,
	"base" integer NOT NULL,
	"feedback" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "classrooms" ADD COLUMN "quarantined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "classroom_individual_grades" ADD CONSTRAINT "classroom_individual_grades_attempt_classroom_attempts_id_fk" FOREIGN KEY ("attempt") REFERENCES "public"."classroom_attempts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_individual_grades" ADD CONSTRAINT "classroom_individual_grades_student_users_id_fk" FOREIGN KEY ("student") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_individual_grades" ADD CONSTRAINT "classroom_individual_grades_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "classroom_individual_grades_attempt_student_created_at_index" ON "classroom_individual_grades" USING btree ("attempt","student","created_at");