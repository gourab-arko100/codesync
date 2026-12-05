CREATE TABLE "code_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"author" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"task" uuid,
	"base_snapshot" uuid,
	"target_snapshot" uuid,
	"revision" text NOT NULL,
	"archived_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "debug_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session" uuid NOT NULL,
	"author" text NOT NULL,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"file" uuid,
	"path" text,
	"line" integer,
	"revision" text,
	"execution_source" text,
	"task" uuid,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "debug_participants" (
	"session" uuid NOT NULL,
	"user" text NOT NULL,
	"joined" boolean DEFAULT false NOT NULL,
	CONSTRAINT "debug_participants_session_user_pk" PRIMARY KEY("session","user")
);
--> statement-breakpoint
CREATE TABLE "debug_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"author" text NOT NULL,
	"title" text NOT NULL,
	"problem" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"resolution" jsonb,
	"resolved_by" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "replay_checkpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"generation" uuid NOT NULL,
	"lineage" uuid NOT NULL,
	"path" text NOT NULL,
	"state" "bytea" NOT NULL,
	"hash" text NOT NULL,
	"bytes" integer NOT NULL,
	"bucket" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "replay_checkpoints_generation_bucket_unique" UNIQUE("generation","bucket")
);
--> statement-breakpoint
CREATE TABLE "review_assignments" (
	"review" uuid NOT NULL,
	"user" text NOT NULL,
	CONSTRAINT "review_assignments_review_user_pk" PRIMARY KEY("review","user")
);
--> statement-breakpoint
CREATE TABLE "review_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread" uuid NOT NULL,
	"actor" text NOT NULL,
	"body" text NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review" uuid NOT NULL,
	"actor" text NOT NULL,
	"status" text NOT NULL,
	"revision" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review" uuid NOT NULL,
	"file" uuid,
	"lineage" uuid,
	"path" text NOT NULL,
	"base_path" text,
	"baseState" "bytea",
	"state" "bytea",
	"exists" boolean DEFAULT true NOT NULL,
	"base_exists" boolean DEFAULT false NOT NULL,
	"binary" boolean DEFAULT false NOT NULL,
	"base_binary" boolean DEFAULT false NOT NULL,
	"hash" text NOT NULL,
	"start_line" integer,
	"end_line" integer
);
--> statement-breakpoint
CREATE TABLE "review_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review" uuid NOT NULL,
	"file" uuid,
	"author" text NOT NULL,
	"start_line" integer,
	"end_line" integer,
	"start_anchor" text,
	"end_anchor" text,
	"quote" text,
	"task" uuid,
	"replacement" text,
	"suggestion" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "code_reviews" ADD CONSTRAINT "code_reviews_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_reviews" ADD CONSTRAINT "code_reviews_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_reviews" ADD CONSTRAINT "code_reviews_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_entries" ADD CONSTRAINT "debug_entries_session_debug_sessions_id_fk" FOREIGN KEY ("session") REFERENCES "public"."debug_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_entries" ADD CONSTRAINT "debug_entries_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_entries" ADD CONSTRAINT "debug_entries_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_participants" ADD CONSTRAINT "debug_participants_session_debug_sessions_id_fk" FOREIGN KEY ("session") REFERENCES "public"."debug_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_participants" ADD CONSTRAINT "debug_participants_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_sessions" ADD CONSTRAINT "debug_sessions_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_sessions" ADD CONSTRAINT "debug_sessions_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debug_sessions" ADD CONSTRAINT "debug_sessions_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "replay_checkpoints" ADD CONSTRAINT "replay_checkpoints_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_assignments" ADD CONSTRAINT "review_assignments_review_code_reviews_id_fk" FOREIGN KEY ("review") REFERENCES "public"."code_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_assignments" ADD CONSTRAINT "review_assignments_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_comments" ADD CONSTRAINT "review_comments_thread_review_threads_id_fk" FOREIGN KEY ("thread") REFERENCES "public"."review_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_comments" ADD CONSTRAINT "review_comments_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_review_code_reviews_id_fk" FOREIGN KEY ("review") REFERENCES "public"."code_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_decisions" ADD CONSTRAINT "review_decisions_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_files" ADD CONSTRAINT "review_files_review_code_reviews_id_fk" FOREIGN KEY ("review") REFERENCES "public"."code_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_threads" ADD CONSTRAINT "review_threads_review_code_reviews_id_fk" FOREIGN KEY ("review") REFERENCES "public"."code_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_threads" ADD CONSTRAINT "review_threads_file_review_files_id_fk" FOREIGN KEY ("file") REFERENCES "public"."review_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_threads" ADD CONSTRAINT "review_threads_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_threads" ADD CONSTRAINT "review_threads_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "code_reviews_project_updated_at_index" ON "code_reviews" USING btree ("project","updated_at");--> statement-breakpoint
CREATE INDEX "code_reviews_task_index" ON "code_reviews" USING btree ("task");--> statement-breakpoint
CREATE INDEX "debug_entries_session_created_at_index" ON "debug_entries" USING btree ("session","created_at");--> statement-breakpoint
CREATE INDEX "debug_participants_user_index" ON "debug_participants" USING btree ("user");--> statement-breakpoint
CREATE INDEX "debug_sessions_project_created_at_index" ON "debug_sessions" USING btree ("project","created_at");--> statement-breakpoint
CREATE INDEX "replay_checkpoints_project_created_at_index" ON "replay_checkpoints" USING btree ("project","created_at");--> statement-breakpoint
CREATE INDEX "replay_checkpoints_project_lineage_created_at_index" ON "replay_checkpoints" USING btree ("project","lineage","created_at");--> statement-breakpoint
CREATE INDEX "review_assignments_user_index" ON "review_assignments" USING btree ("user");--> statement-breakpoint
CREATE INDEX "review_comments_thread_created_at_index" ON "review_comments" USING btree ("thread","created_at");--> statement-breakpoint
CREATE INDEX "review_decisions_review_created_at_index" ON "review_decisions" USING btree ("review","created_at");--> statement-breakpoint
CREATE INDEX "review_files_review_index" ON "review_files" USING btree ("review");--> statement-breakpoint
CREATE INDEX "review_files_file_index" ON "review_files" USING btree ("file");--> statement-breakpoint
CREATE INDEX "review_threads_review_created_at_index" ON "review_threads" USING btree ("review","created_at");--> statement-breakpoint
CREATE INDEX "review_threads_task_index" ON "review_threads" USING btree ("task");