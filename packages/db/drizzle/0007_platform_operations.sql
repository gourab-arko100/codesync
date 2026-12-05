CREATE TABLE "abuse_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter" text NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"assignee" text,
	"priority" text DEFAULT 'normal' NOT NULL,
	"evidence" text,
	"resolution" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "abuse_reports_reporter_kind_target_unique" UNIQUE("reporter","kind","target")
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"severity" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "maintenance_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"outcome" text NOT NULL,
	"dry_run" boolean NOT NULL,
	"counts" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_mutes" (
	"user" text NOT NULL,
	"project" uuid NOT NULL,
	CONSTRAINT "notification_mutes_user_project_pk" PRIMARY KEY("user","project")
);
--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"user" text PRIMARY KEY NOT NULL,
	"disabled" text[] DEFAULT '{}' NOT NULL,
	"reminder_days" integer DEFAULT 3 NOT NULL,
	"desktop" boolean DEFAULT false NOT NULL,
	"quiet_start" integer,
	"quiet_end" integer,
	CONSTRAINT "notification_days_range" CHECK ("notification_settings"."reminder_days" between 1 and 30)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient" text NOT NULL,
	"key" text NOT NULL,
	"category" text NOT NULL,
	"event" text NOT NULL,
	"project" uuid,
	"conversation" uuid,
	"task" uuid,
	"announcement" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	"dismissed_at" timestamp with time zone,
	CONSTRAINT "notifications_recipient_key_unique" UNIQUE("recipient","key")
);
--> statement-breakpoint
CREATE TABLE "platform_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target" text NOT NULL,
	"reason" text NOT NULL,
	"outcome" text DEFAULT 'success' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "quarantined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "registered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "platform_role" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "messaging_restricted_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_reporter_users_id_fk" FOREIGN KEY ("reporter") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_assignee_users_id_fk" FOREIGN KEY ("assignee") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_mutes" ADD CONSTRAINT "notification_mutes_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_mutes" ADD CONSTRAINT "notification_mutes_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_users_id_fk" FOREIGN KEY ("recipient") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_audit" ADD CONSTRAINT "platform_audit_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "abuse_reports_status_created_at_index" ON "abuse_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "abuse_reports_reporter_created_at_index" ON "abuse_reports" USING btree ("reporter","created_at");--> statement-breakpoint
CREATE INDEX "announcements_status_published_at_index" ON "announcements" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "maintenance_runs_created_at_index" ON "maintenance_runs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "notifications_recipient_created_at_id_index" ON "notifications" USING btree ("recipient","created_at","id");--> statement-breakpoint
CREATE INDEX "notifications_recipient_read_at_index" ON "notifications" USING btree ("recipient","read_at");--> statement-breakpoint
CREATE INDEX "notifications_created_at_index" ON "notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "platform_audit_created_at_id_index" ON "platform_audit" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "platform_audit_target_type_target_index" ON "platform_audit" USING btree ("target_type","target");
--> statement-breakpoint

CREATE FUNCTION codesync_notify(person text, event_key text, kind text, event_name text, project_id uuid, conversation_id uuid, task_id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF person IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE id=person AND disabled_at IS NULL) THEN RETURN; END IF;
  IF kind <> 'security' AND EXISTS (SELECT 1 FROM notification_settings WHERE "user"=person AND kind=ANY(disabled)) THEN RETURN; END IF;
  IF kind <> 'security' AND project_id IS NOT NULL AND EXISTS (SELECT 1 FROM notification_mutes WHERE "user"=person AND project=project_id) THEN RETURN; END IF;
  IF conversation_id IS NOT NULL AND EXISTS (SELECT 1 FROM conversation_settings WHERE "user"=person AND conversation=conversation_id AND muted) THEN RETURN; END IF;
  INSERT INTO notifications (recipient,key,category,event,project,conversation,task)
    VALUES (person,event_key,kind,event_name,project_id,conversation_id,task_id)
    ON CONFLICT (recipient,key) DO NOTHING;
END $$;
--> statement-breakpoint
CREATE FUNCTION codesync_notify_chat() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c conversations%ROWTYPE; recipient_id text; normalized text;
BEGIN
  IF TG_TABLE_NAME='messages' THEN
    SELECT * INTO c FROM conversations WHERE id=NEW.conversation;
    IF NOT FOUND THEN RETURN NEW; END IF;
    IF c.project IS NULL THEN
      recipient_id:=CASE WHEN c.first_user=NEW.author THEN c.second_user ELSE c.first_user END;
      PERFORM codesync_notify(recipient_id,'message:'||NEW.id,'message','message.direct',NULL,c.id,NULL);
    ELSE
      normalized:=lower(NEW.body);
      FOR recipient_id IN SELECT u.id FROM users u JOIN members m ON m."user"=u.id WHERE m.project=c.project AND u.id<>NEW.author AND u.username IS NOT NULL AND normalized ~ ('(^|[^a-z0-9_])@'||u.username||'($|[^a-z0-9_])')
      LOOP PERFORM codesync_notify(recipient_id,'mention:'||NEW.id,'mention','message.mention',c.project,c.id,NULL); END LOOP;
    END IF;
    IF NEW.reply IS NOT NULL THEN
      SELECT author INTO recipient_id FROM messages WHERE id=NEW.reply AND conversation=c.id AND deleted_at IS NULL;
      IF recipient_id<>NEW.author THEN PERFORM codesync_notify(recipient_id,'reply:'||NEW.id,'message','message.reply',c.project,c.id,NULL); END IF;
    END IF;
  ELSE
    IF NEW.project IS NOT NULL THEN RETURN NEW; END IF;
    IF NEW.request='pending' AND (TG_OP='INSERT' OR OLD.request IS DISTINCT FROM NEW.request) THEN
      recipient_id:=CASE WHEN NEW.first_user=NEW.requester THEN NEW.second_user ELSE NEW.first_user END;
      PERFORM codesync_notify(recipient_id,'request:'||NEW.id||':'||NEW.revision,'message','message.request',NULL,NEW.id,NULL);
    ELSIF TG_OP='UPDATE' AND OLD.request='pending' AND NEW.request='accepted' THEN
      PERFORM codesync_notify(NEW.requester,'accepted:'||NEW.id||':'||NEW.revision,'message','message.accepted',NULL,NEW.id,NULL);
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER codesync_message_notification AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION codesync_notify_chat();
--> statement-breakpoint
CREATE TRIGGER codesync_request_notification AFTER INSERT OR UPDATE OF request ON conversations FOR EACH ROW EXECUTE FUNCTION codesync_notify_chat();
--> statement-breakpoint
CREATE FUNCTION codesync_notify_project_activity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE person text; kind text;
BEGIN
  IF NEW.kind IN ('snapshot.restore','snapshot.restore-file') THEN kind:='version';
  ELSIF NEW.kind IN ('contribution.create','contribution.edit') THEN kind:='contribution';
  ELSIF NEW.kind IN ('project.archive','project.restore','member.transfer') THEN kind:='project';
  ELSIF NEW.kind IN ('task.comment','task.move','task.review','task.complete') THEN kind:='task';
  ELSE RETURN NEW;
  END IF;
  IF kind='contribution' THEN
    FOR person IN SELECT "user" FROM members WHERE project=NEW.project AND role='owner' AND "user"<>NEW.actor
    LOOP PERFORM codesync_notify(person,'contribution:'||NEW.id,'contribution',NEW.kind,NEW.project,NULL,NULL); END LOOP;
  ELSIF kind='task' THEN
    FOR person IN SELECT "user" FROM task_assignments WHERE task=NEW.task AND "user"<>NEW.actor
    LOOP PERFORM codesync_notify(person,'activity:'||NEW.id,kind,NEW.kind,NEW.project,NULL,NEW.task); END LOOP;
    IF NEW.kind='task.complete' THEN
      FOR person IN SELECT DISTINCT a."user" FROM task_dependencies d JOIN task_assignments a ON a.task=d.task WHERE d.prerequisite=NEW.task AND a."user"<>NEW.actor
      LOOP PERFORM codesync_notify(person,'dependency:'||NEW.id,'task','task.dependency',NEW.project,NULL,NULL); END LOOP;
    END IF;
  ELSE
    FOR person IN SELECT "user" FROM members WHERE project=NEW.project AND "user"<>NEW.actor
    LOOP PERFORM codesync_notify(person,'activity:'||NEW.id,kind,NEW.kind,NEW.project,NULL,NULL); END LOOP;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER codesync_activity_notification AFTER INSERT ON activity FOR EACH ROW EXECUTE FUNCTION codesync_notify_project_activity();
--> statement-breakpoint
CREATE FUNCTION codesync_notify_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p uuid;
BEGIN
  SELECT project INTO p FROM tasks WHERE id=NEW.task;
  PERFORM codesync_notify(NEW."user",'assignment:'||gen_random_uuid(),'task','task.assigned',p,NULL,NEW.task);
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER codesync_assignment_notification AFTER INSERT ON task_assignments FOR EACH ROW EXECUTE FUNCTION codesync_notify_assignment();
--> statement-breakpoint
CREATE FUNCTION codesync_notify_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF EXISTS (SELECT 1 FROM projects WHERE id=OLD.project) THEN
      PERFORM codesync_notify(OLD."user",'member:'||gen_random_uuid(),'project','project.removed',OLD.project,NULL,NULL);
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
    PERFORM codesync_notify(NEW."user",'member:'||gen_random_uuid(),'project','project.role',NEW.project,NULL,NULL);
  ELSIF TG_OP='INSERT' AND NEW.role<>'owner' THEN
    PERFORM codesync_notify(NEW."user",'member:'||gen_random_uuid(),'project','project.joined',NEW.project,NULL,NULL);
    PERFORM codesync_notify((SELECT "user" FROM members WHERE project=NEW.project AND role='owner' LIMIT 1),'member:'||gen_random_uuid(),'project','project.invite-accepted',NEW.project,NULL,NULL);
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER codesync_member_notification AFTER INSERT OR UPDATE OF role OR DELETE ON members FOR EACH ROW EXECUTE FUNCTION codesync_notify_membership();

--> statement-breakpoint
CREATE FUNCTION codesync_report_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO abuse_reports (reporter,kind,target,category,description,evidence)
  SELECT NEW."user",'message',NEW.message::text,'abuse',left(NEW.reason,1000),left(body,1200) FROM messages WHERE id=NEW.message
  ON CONFLICT (reporter,kind,target) DO NOTHING;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER codesync_message_report AFTER INSERT ON message_reports FOR EACH ROW EXECUTE FUNCTION codesync_report_evidence();
--> statement-breakpoint
INSERT INTO abuse_reports (reporter,kind,target,category,description,evidence,created_at,updated_at)
SELECT r."user",'message',r.message::text,'abuse',left(r.reason,1000),left(m.body,1200),r.created_at,r.created_at
FROM message_reports r JOIN messages m ON m.id=r.message
ON CONFLICT (reporter,kind,target) DO NOTHING;
--> statement-breakpoint
INSERT INTO platform_audit(actor,action,target_type,target,reason,created_at)
SELECT id,'account.deletion-completed','user',id,'Retained Clerk deletion tombstone',disabled_at FROM users WHERE disabled_at IS NOT NULL;
