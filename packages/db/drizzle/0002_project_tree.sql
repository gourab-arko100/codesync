CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"url" text NOT NULL,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "folders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"path" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"trash_group" uuid
);
--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "asset" uuid;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "trash_group" uuid;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "folders" ADD CONSTRAINT "folders_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assets_project_index" ON "assets" USING btree ("project");--> statement-breakpoint
CREATE UNIQUE INDEX "folders_active_path_idx" ON "folders" USING btree ("project","path") WHERE deleted_at IS NULL;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_asset_assets_id_fk" FOREIGN KEY ("asset") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
INSERT INTO folders (project, path)
SELECT DISTINCT project, array_to_string(parts[1:n], '/')
FROM (SELECT project, string_to_array(path, '/') AS parts FROM files WHERE deleted_at IS NULL) AS source
CROSS JOIN LATERAL generate_series(1, cardinality(parts) - 1) AS prefix(n)
ON CONFLICT DO NOTHING;
