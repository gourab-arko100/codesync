CREATE TABLE "workspace_run_settings" (
	"project" uuid NOT NULL,
	"scope" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"configuration" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_run_settings_project_scope_pk" PRIMARY KEY("project","scope")
);
--> statement-breakpoint
ALTER TABLE "workspace_run_settings" ADD CONSTRAINT "workspace_run_settings_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_run_settings_scope_index" ON "workspace_run_settings" USING btree ("scope");