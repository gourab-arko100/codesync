CREATE TABLE "assignment_extensions" (
	"assignment" uuid NOT NULL,
	"subject" text NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	CONSTRAINT "assignment_extensions_assignment_subject_pk" PRIMARY KEY("assignment","subject")
);
--> statement-breakpoint
CREATE TABLE "assignment_links" (
	"assignment" uuid NOT NULL,
	"subject" text NOT NULL,
	"project" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignment_links_assignment_subject_pk" PRIMARY KEY("assignment","subject")
);
--> statement-breakpoint
CREATE TABLE "assignment_team_members" (
	"assignment" uuid NOT NULL,
	"team" uuid NOT NULL,
	"user" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignment_team_members_assignment_user_pk" PRIMARY KEY("assignment","user")
);
--> statement-breakpoint
CREATE TABLE "assignment_teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment" uuid NOT NULL,
	"leader" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"classroom" uuid NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"publish_at" timestamp with time zone NOT NULL,
	"expires" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_artifacts" (
	"attempt" uuid PRIMARY KEY NOT NULL,
	"bytes" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"classroom" uuid NOT NULL,
	"title" text NOT NULL,
	"instructions" text NOT NULL,
	"mode" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"policy" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment" uuid NOT NULL,
	"actor" text NOT NULL,
	"subject" text NOT NULL,
	"roster" jsonb NOT NULL,
	"label" text NOT NULL,
	"number" integer NOT NULL,
	"request" uuid NOT NULL,
	"title" text NOT NULL,
	"snapshot" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"manifest" jsonb NOT NULL,
	"validation" jsonb NOT NULL,
	"late" boolean NOT NULL,
	"policy_version" integer NOT NULL,
	"rubric" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "classroom_attempts_assignment_subject_number_unique" UNIQUE("assignment","subject","number"),
	CONSTRAINT "classroom_attempts_assignment_actor_request_unique" UNIQUE("assignment","actor","request")
);
--> statement-breakpoint
CREATE TABLE "classroom_evaluations" (
	"attempt" uuid PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"marks" jsonb NOT NULL,
	"feedback" text NOT NULL,
	"total" integer NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_grade_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt" uuid NOT NULL,
	"actor" text NOT NULL,
	"record" jsonb NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classroom_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"classroom" uuid NOT NULL,
	"hash" text NOT NULL,
	"recipient" text,
	"expires" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "classroom_invites_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "classroom_members" (
	"classroom" uuid NOT NULL,
	"user" text NOT NULL,
	"role" text DEFAULT 'student' NOT NULL,
	"permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "classroom_members_classroom_user_pk" PRIMARY KEY("classroom","user")
);
--> statement-breakpoint
CREATE TABLE "classroom_rubrics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"classroom" uuid NOT NULL,
	"name" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"criteria" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classrooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" text NOT NULL,
	"name" text NOT NULL,
	"profile" jsonb NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"capacity" integer DEFAULT 40 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faculty_applications" (
	"user" text PRIMARY KEY NOT NULL,
	"profile" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assignment_extensions" ADD CONSTRAINT "assignment_extensions_assignment_classroom_assignments_id_fk" FOREIGN KEY ("assignment") REFERENCES "public"."classroom_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_links" ADD CONSTRAINT "assignment_links_assignment_classroom_assignments_id_fk" FOREIGN KEY ("assignment") REFERENCES "public"."classroom_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_links" ADD CONSTRAINT "assignment_links_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_team_members" ADD CONSTRAINT "assignment_team_members_assignment_classroom_assignments_id_fk" FOREIGN KEY ("assignment") REFERENCES "public"."classroom_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_team_members" ADD CONSTRAINT "assignment_team_members_team_assignment_teams_id_fk" FOREIGN KEY ("team") REFERENCES "public"."assignment_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_team_members" ADD CONSTRAINT "assignment_team_members_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_teams" ADD CONSTRAINT "assignment_teams_assignment_classroom_assignments_id_fk" FOREIGN KEY ("assignment") REFERENCES "public"."classroom_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_teams" ADD CONSTRAINT "assignment_teams_leader_users_id_fk" FOREIGN KEY ("leader") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_announcements" ADD CONSTRAINT "classroom_announcements_classroom_classrooms_id_fk" FOREIGN KEY ("classroom") REFERENCES "public"."classrooms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_artifacts" ADD CONSTRAINT "classroom_artifacts_attempt_classroom_attempts_id_fk" FOREIGN KEY ("attempt") REFERENCES "public"."classroom_attempts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_assignments" ADD CONSTRAINT "classroom_assignments_classroom_classrooms_id_fk" FOREIGN KEY ("classroom") REFERENCES "public"."classrooms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_attempts" ADD CONSTRAINT "classroom_attempts_assignment_classroom_assignments_id_fk" FOREIGN KEY ("assignment") REFERENCES "public"."classroom_assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_attempts" ADD CONSTRAINT "classroom_attempts_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_evaluations" ADD CONSTRAINT "classroom_evaluations_attempt_classroom_attempts_id_fk" FOREIGN KEY ("attempt") REFERENCES "public"."classroom_attempts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_evaluations" ADD CONSTRAINT "classroom_evaluations_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_grade_revisions" ADD CONSTRAINT "classroom_grade_revisions_attempt_classroom_attempts_id_fk" FOREIGN KEY ("attempt") REFERENCES "public"."classroom_attempts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_grade_revisions" ADD CONSTRAINT "classroom_grade_revisions_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_invites" ADD CONSTRAINT "classroom_invites_classroom_classrooms_id_fk" FOREIGN KEY ("classroom") REFERENCES "public"."classrooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_invites" ADD CONSTRAINT "classroom_invites_recipient_users_id_fk" FOREIGN KEY ("recipient") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_members" ADD CONSTRAINT "classroom_members_classroom_classrooms_id_fk" FOREIGN KEY ("classroom") REFERENCES "public"."classrooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_members" ADD CONSTRAINT "classroom_members_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classroom_rubrics" ADD CONSTRAINT "classroom_rubrics_classroom_classrooms_id_fk" FOREIGN KEY ("classroom") REFERENCES "public"."classrooms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faculty_applications" ADD CONSTRAINT "faculty_applications_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assignment_links_project_index" ON "assignment_links" USING btree ("project");--> statement-breakpoint
CREATE INDEX "assignment_team_members_team_index" ON "assignment_team_members" USING btree ("team");--> statement-breakpoint
CREATE INDEX "assignment_teams_assignment_index" ON "assignment_teams" USING btree ("assignment");--> statement-breakpoint
CREATE INDEX "classroom_announcements_classroom_publish_at_index" ON "classroom_announcements" USING btree ("classroom","publish_at");--> statement-breakpoint
CREATE INDEX "classroom_assignments_classroom_status_index" ON "classroom_assignments" USING btree ("classroom","status");--> statement-breakpoint
CREATE INDEX "classroom_attempts_assignment_created_at_index" ON "classroom_attempts" USING btree ("assignment","created_at");--> statement-breakpoint
CREATE INDEX "classroom_grade_revisions_attempt_created_at_index" ON "classroom_grade_revisions" USING btree ("attempt","created_at");--> statement-breakpoint
CREATE INDEX "classroom_invites_classroom_index" ON "classroom_invites" USING btree ("classroom");--> statement-breakpoint
CREATE INDEX "classroom_members_user_status_index" ON "classroom_members" USING btree ("user","status");--> statement-breakpoint
CREATE INDEX "classroom_members_classroom_status_index" ON "classroom_members" USING btree ("classroom","status");--> statement-breakpoint
CREATE INDEX "classroom_rubrics_classroom_index" ON "classroom_rubrics" USING btree ("classroom");--> statement-breakpoint
CREATE INDEX "classrooms_owner_index" ON "classrooms" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "faculty_applications_status_created_at_index" ON "faculty_applications" USING btree ("status","created_at");