CREATE TABLE "github_accounts" (
	"user" text PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"login" text NOT NULL,
	"avatar" text,
	"access" text NOT NULL,
	"refresh" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "github_accounts_provider_id_unique" UNIQUE("provider_id")
);
--> statement-breakpoint
CREATE TABLE "github_links" (
	"project" uuid PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"repository" text NOT NULL,
	"installation" text NOT NULL,
	"slug" text NOT NULL,
	"branch" text NOT NULL,
	"private" boolean NOT NULL,
	"base" text NOT NULL,
	"tree" text NOT NULL,
	"entries" jsonb NOT NULL,
	"remote" text,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "github_oauth_states" (
	"hash" text PRIMARY KEY NOT NULL,
	"user" text NOT NULL,
	"verifier" text NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "github_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project" uuid NOT NULL,
	"actor" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"base" text NOT NULL,
	"commit" text,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "github_stages" (
	"project" uuid NOT NULL,
	"path" text NOT NULL,
	"sha" text,
	"mode" text NOT NULL,
	"content" "bytea",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "github_stages_project_path_pk" PRIMARY KEY("project","path")
);
--> statement-breakpoint
CREATE TABLE "github_webhook_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "github_accounts" ADD CONSTRAINT "github_accounts_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_links" ADD CONSTRAINT "github_links_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_links" ADD CONSTRAINT "github_links_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_oauth_states" ADD CONSTRAINT "github_oauth_states_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_operations" ADD CONSTRAINT "github_operations_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_operations" ADD CONSTRAINT "github_operations_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_stages" ADD CONSTRAINT "github_stages_project_github_links_project_fk" FOREIGN KEY ("project") REFERENCES "public"."github_links"("project") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "github_links_repository_index" ON "github_links" USING btree ("repository");--> statement-breakpoint
CREATE INDEX "github_links_installation_index" ON "github_links" USING btree ("installation");--> statement-breakpoint
CREATE INDEX "github_oauth_states_user_index" ON "github_oauth_states" USING btree ("user");--> statement-breakpoint
CREATE INDEX "github_oauth_states_expires_index" ON "github_oauth_states" USING btree ("expires");--> statement-breakpoint
CREATE INDEX "github_operations_project_created_at_index" ON "github_operations" USING btree ("project","created_at");