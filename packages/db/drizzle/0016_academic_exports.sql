CREATE TABLE "academic_members" (
	"project" uuid NOT NULL,
	"user" text NOT NULL,
	"profile" jsonb NOT NULL,
	"share_id" boolean DEFAULT false NOT NULL,
	CONSTRAINT "academic_members_project_user_pk" PRIMARY KEY("project","user")
);
--> statement-breakpoint
CREATE TABLE "academic_projects" (
	"project" uuid PRIMARY KEY NOT NULL,
	"profile" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "academic_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"creator" text NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"configuration" jsonb NOT NULL,
	"data" jsonb,
	"fingerprint" text,
	"generated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documentation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"file" uuid NOT NULL,
	"category" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documentation_file_unique" UNIQUE("file")
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"creator" text NOT NULL,
	"title" text NOT NULL,
	"configuration" jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"validation" jsonb,
	"manifest" jsonb,
	"fingerprint" text,
	"asset" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic_members" ADD CONSTRAINT "academic_members_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_members" ADD CONSTRAINT "academic_members_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_projects" ADD CONSTRAINT "academic_projects_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_reports" ADD CONSTRAINT "academic_reports_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_reports" ADD CONSTRAINT "academic_reports_creator_users_id_fk" FOREIGN KEY ("creator") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentation" ADD CONSTRAINT "documentation_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentation" ADD CONSTRAINT "documentation_file_files_id_fk" FOREIGN KEY ("file") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_creator_users_id_fk" FOREIGN KEY ("creator") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_asset_assets_id_fk" FOREIGN KEY ("asset") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_reports_project_creator_created_at_index" ON "academic_reports" USING btree ("project","creator","created_at");--> statement-breakpoint
CREATE INDEX "documentation_project_position_index" ON "documentation" USING btree ("project","position");--> statement-breakpoint
CREATE INDEX "submissions_project_creator_created_at_index" ON "submissions" USING btree ("project","creator","created_at");--> statement-breakpoint
CREATE INDEX "submissions_asset_index" ON "submissions" USING btree ("asset");
--> statement-breakpoint
CREATE FUNCTION codesync_remove_academic_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM academic_members WHERE project = OLD.project AND "user" = OLD."user";
  RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER codesync_remove_academic_member AFTER DELETE ON members FOR EACH ROW EXECUTE FUNCTION codesync_remove_academic_member();
