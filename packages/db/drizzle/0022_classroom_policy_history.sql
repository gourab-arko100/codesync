CREATE TABLE "assignment_policy_versions" (
	"assignment" uuid NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignment_policy_versions_assignment_version_pk" PRIMARY KEY("assignment","version")
);
--> statement-breakpoint
ALTER TABLE "assignment_policy_versions" ADD CONSTRAINT "assignment_policy_versions_assignment_classroom_assignments_id_fk" FOREIGN KEY ("assignment") REFERENCES "public"."classroom_assignments"("id") ON DELETE restrict ON UPDATE no action;

--> statement-breakpoint
INSERT INTO assignment_policy_versions (assignment, version, content)
SELECT id, version, jsonb_build_object('title', title, 'instructions', instructions, 'mode', mode, 'status', status, 'policy', policy)
FROM classroom_assignments;
--> statement-breakpoint
CREATE FUNCTION codesync_record_assignment_policy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO assignment_policy_versions (assignment, version, content)
  VALUES (NEW.id, NEW.version, jsonb_build_object('title', NEW.title, 'instructions', NEW.instructions, 'mode', NEW.mode, 'status', NEW.status, 'policy', NEW.policy));
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER codesync_assignment_policy_history AFTER INSERT OR UPDATE OF version ON classroom_assignments
FOR EACH ROW EXECUTE FUNCTION codesync_record_assignment_policy();
