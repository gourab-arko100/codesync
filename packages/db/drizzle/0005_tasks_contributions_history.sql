CREATE TABLE "editing_signals" (
	"project" uuid NOT NULL,
	"file" uuid NOT NULL,
	"actor" text NOT NULL,
	"hour" timestamp with time zone NOT NULL,
	"path" text NOT NULL,
	CONSTRAINT "editing_signals_project_file_actor_hour_pk" PRIMARY KEY("project","file","actor","hour")
);
--> statement-breakpoint
CREATE TABLE "manual_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"author" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"day" date NOT NULL,
	"minutes" integer,
	"task" uuid,
	"file" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"creator" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"automatic" boolean DEFAULT false NOT NULL,
	"fingerprint" text NOT NULL,
	"file_count" integer NOT NULL,
	"logical_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshot_contents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"hash" text NOT NULL,
	"state" "bytea" NOT NULL,
	"size" integer NOT NULL,
	CONSTRAINT "snapshot_contents_project_hash_unique" UNIQUE("project","hash")
);
--> statement-breakpoint
CREATE TABLE "snapshot_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot" uuid NOT NULL,
	"original" uuid,
	"kind" text NOT NULL,
	"path" text NOT NULL,
	"content" uuid,
	"asset" uuid,
	"saved_at" timestamp with time zone,
	CONSTRAINT "snapshot_entries_snapshot_kind_path_unique" UNIQUE("snapshot","kind","path")
);
--> statement-breakpoint
CREATE TABLE "task_assignments" (
	"task" uuid NOT NULL,
	"user" text NOT NULL,
	CONSTRAINT "task_assignments_task_user_pk" PRIMARY KEY("task","user")
);
--> statement-breakpoint
CREATE TABLE "task_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task" uuid NOT NULL,
	"asset" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task" uuid NOT NULL,
	"author" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_dependencies" (
	"task" uuid NOT NULL,
	"prerequisite" uuid NOT NULL,
	CONSTRAINT "task_dependencies_task_prerequisite_pk" PRIMARY KEY("task","prerequisite"),
	CONSTRAINT "task_dependency_not_self" CHECK ("task_dependencies"."task"<>"task_dependencies"."prerequisite")
);
--> statement-breakpoint
CREATE TABLE "task_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task" uuid NOT NULL,
	"file" uuid,
	"path" text NOT NULL,
	"start_line" integer,
	"end_line" integer
);
--> statement-breakpoint
CREATE TABLE "task_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task" uuid NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"checked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "task" uuid;--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "file" uuid;--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "snapshot" uuid;--> statement-breakpoint
ALTER TABLE "project_preferences" ADD COLUMN "task_view" text DEFAULT 'Kanban' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "creator" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "priority" text DEFAULT 'Medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "deadline" date;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "category" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "labels" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "first_completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "editing_signals" ADD CONSTRAINT "editing_signals_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editing_signals" ADD CONSTRAINT "editing_signals_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_contributions" ADD CONSTRAINT "manual_contributions_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_contributions" ADD CONSTRAINT "manual_contributions_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_contributions" ADD CONSTRAINT "manual_contributions_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_contributions" ADD CONSTRAINT "manual_contributions_file_files_id_fk" FOREIGN KEY ("file") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_snapshots" ADD CONSTRAINT "project_snapshots_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_snapshots" ADD CONSTRAINT "project_snapshots_creator_users_id_fk" FOREIGN KEY ("creator") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_contents" ADD CONSTRAINT "snapshot_contents_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_entries" ADD CONSTRAINT "snapshot_entries_snapshot_project_snapshots_id_fk" FOREIGN KEY ("snapshot") REFERENCES "public"."project_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_entries" ADD CONSTRAINT "snapshot_entries_content_snapshot_contents_id_fk" FOREIGN KEY ("content") REFERENCES "public"."snapshot_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_entries" ADD CONSTRAINT "snapshot_entries_asset_assets_id_fk" FOREIGN KEY ("asset") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_asset_assets_id_fk" FOREIGN KEY ("asset") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD CONSTRAINT "task_dependencies_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD CONSTRAINT "task_dependencies_prerequisite_tasks_id_fk" FOREIGN KEY ("prerequisite") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_files" ADD CONSTRAINT "task_files_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_files" ADD CONSTRAINT "task_files_file_files_id_fk" FOREIGN KEY ("file") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_items" ADD CONSTRAINT "task_items_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "editing_signals_project_hour_index" ON "editing_signals" USING btree ("project","hour");--> statement-breakpoint
CREATE INDEX "manual_contributions_project_day_index" ON "manual_contributions" USING btree ("project","day");--> statement-breakpoint
CREATE INDEX "manual_contributions_project_author_index" ON "manual_contributions" USING btree ("project","author");--> statement-breakpoint
CREATE INDEX "project_snapshots_project_created_at_index" ON "project_snapshots" USING btree ("project","created_at");--> statement-breakpoint
CREATE INDEX "snapshot_entries_original_index" ON "snapshot_entries" USING btree ("original");--> statement-breakpoint
CREATE INDEX "snapshot_entries_content_index" ON "snapshot_entries" USING btree ("content");--> statement-breakpoint
CREATE INDEX "snapshot_entries_asset_index" ON "snapshot_entries" USING btree ("asset");--> statement-breakpoint
CREATE INDEX "task_assignments_user_index" ON "task_assignments" USING btree ("user");--> statement-breakpoint
CREATE INDEX "task_attachments_task_index" ON "task_attachments" USING btree ("task");--> statement-breakpoint
CREATE INDEX "task_attachments_asset_index" ON "task_attachments" USING btree ("asset");--> statement-breakpoint
CREATE INDEX "task_comments_task_created_at_index" ON "task_comments" USING btree ("task","created_at");--> statement-breakpoint
CREATE INDEX "task_dependencies_prerequisite_index" ON "task_dependencies" USING btree ("prerequisite");--> statement-breakpoint
CREATE INDEX "task_files_task_index" ON "task_files" USING btree ("task");--> statement-breakpoint
CREATE INDEX "task_items_task_index" ON "task_items" USING btree ("task");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_creator_users_id_fk" FOREIGN KEY ("creator") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
WITH ranked AS (SELECT id,row_number() over (partition by project,status order by created_at,id) AS slot FROM tasks)
UPDATE tasks SET position=ranked.slot FROM ranked WHERE tasks.id=ranked.id;
--> statement-breakpoint
CREATE FUNCTION codesync_prune_task_assignments() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM task_assignments a USING tasks t WHERE a.task=t.id AND a."user"=OLD."user" AND t.project=OLD.project;
  RETURN OLD;
END
$$;
--> statement-breakpoint
CREATE TRIGGER codesync_member_task_assignments AFTER DELETE ON members FOR EACH ROW EXECUTE FUNCTION codesync_prune_task_assignments();
