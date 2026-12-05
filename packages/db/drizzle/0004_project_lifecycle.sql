CREATE TABLE "project_preferences" (
	"project" uuid NOT NULL,
	"user" text NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"last_opened" timestamp with time zone,
	CONSTRAINT "project_preferences_project_user_pk" PRIMARY KEY("project","user")
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "language" text DEFAULT 'Mixed' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "status" text DEFAULT 'Planning' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "deadline" date;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "biography" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "github" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "portfolio" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "editor_settings" jsonb;--> statement-breakpoint
ALTER TABLE "project_preferences" ADD CONSTRAINT "project_preferences_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_preferences" ADD CONSTRAINT "project_preferences_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_preferences_user_index" ON "project_preferences" USING btree ("user");
--> statement-breakpoint
UPDATE projects p SET updated_at=greatest(p.created_at,
  (select max(a.created_at) from activity a where a.project=p.id),
  (select max(f.updated_at) from files f where f.project=p.id));
--> statement-breakpoint
CREATE FUNCTION codesync_project_activity_timestamp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE projects SET updated_at=greatest(updated_at,NEW.created_at) WHERE id=NEW.project;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER codesync_project_activity_updated AFTER INSERT ON activity FOR EACH ROW
EXECUTE FUNCTION codesync_project_activity_timestamp();
