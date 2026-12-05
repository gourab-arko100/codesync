ALTER TABLE "files" DROP CONSTRAINT "files_project_path_unique";--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "files_active_path_idx" ON "files" USING btree ("project","path") WHERE deleted_at IS NULL;--> statement-breakpoint
CREATE INDEX "files_project_deleted_idx" ON "files" USING btree ("project","deleted_at");