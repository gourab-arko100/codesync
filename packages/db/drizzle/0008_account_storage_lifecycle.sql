CREATE TABLE "storage_cleanup" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storage_cleanup_url_unique" UNIQUE("url")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deletion_requested_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "storage_cleanup_created_at_index" ON "storage_cleanup" USING btree ("created_at");

--> statement-breakpoint
CREATE FUNCTION codesync_active_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE disabled timestamptz;
BEGIN
  IF NEW.role='owner' THEN
    SELECT disabled_at INTO disabled FROM users WHERE id=NEW."user" FOR SHARE;
    IF NOT FOUND OR disabled IS NOT NULL THEN RAISE EXCEPTION 'Project owner account unavailable'; END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER codesync_owner_admission BEFORE INSERT OR UPDATE OF role ON members FOR EACH ROW EXECUTE FUNCTION codesync_active_owner();
--> statement-breakpoint
CREATE FUNCTION codesync_task_mentions() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p uuid; person text;
BEGIN
  SELECT project INTO p FROM tasks WHERE id=NEW.task;
  FOR person IN SELECT u.id FROM users u JOIN members m ON m."user"=u.id
    WHERE m.project=p AND u.id<>NEW.author AND u.username IS NOT NULL
    AND lower(NEW.body) ~ ('(^|[^a-z0-9_])@'||u.username||'($|[^a-z0-9_])')
  LOOP
    PERFORM codesync_notify(person,'task-mention:'||NEW.id,'mention','task.mention',p,NULL,NEW.task);
  END LOOP;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER codesync_task_mention_notification AFTER INSERT ON task_comments FOR EACH ROW EXECUTE FUNCTION codesync_task_mentions();
