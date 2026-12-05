CREATE TABLE "github_references" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"author" text NOT NULL,
	"kind" text NOT NULL,
	"number" integer NOT NULL,
	"task" uuid,
	"review" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "github_references_project_kind_number_task_unique" UNIQUE("project","kind","number","task"),
	CONSTRAINT "github_references_project_kind_number_review_unique" UNIQUE("project","kind","number","review"),
	CONSTRAINT "github_reference_target" CHECK (("github_references"."task" is not null) <> ("github_references"."review" is not null))
);
--> statement-breakpoint
ALTER TABLE "github_references" ADD CONSTRAINT "github_references_project_github_links_project_fk" FOREIGN KEY ("project") REFERENCES "public"."github_links"("project") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_references" ADD CONSTRAINT "github_references_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_references" ADD CONSTRAINT "github_references_task_tasks_id_fk" FOREIGN KEY ("task") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_references" ADD CONSTRAINT "github_references_review_code_reviews_id_fk" FOREIGN KEY ("review") REFERENCES "public"."code_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "github_references_project_index" ON "github_references" USING btree ("project");