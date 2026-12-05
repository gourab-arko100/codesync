CREATE TABLE "academic_report_grants" (
	"report" uuid NOT NULL,
	"project" uuid NOT NULL,
	"recipient" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_report_grants_report_recipient_pk" PRIMARY KEY("report","recipient")
);
--> statement-breakpoint
ALTER TABLE "academic_report_grants" ADD CONSTRAINT "academic_report_grants_report_academic_reports_id_fk" FOREIGN KEY ("report") REFERENCES "public"."academic_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_report_grants" ADD CONSTRAINT "academic_report_grants_project_recipient_members_project_user_fk" FOREIGN KEY ("project","recipient") REFERENCES "public"."members"("project","user") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_report_grants_project_recipient_expires_index" ON "academic_report_grants" USING btree ("project","recipient","expires");