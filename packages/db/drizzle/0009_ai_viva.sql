CREATE TABLE "ai_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" text NOT NULL,
	"project" uuid,
	"title" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation" uuid NOT NULL,
	"role" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_policy" (
	"id" integer PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"daily" integer,
	"monthly" integer,
	"global_daily" integer
);
--> statement-breakpoint
CREATE TABLE "ai_preferences" (
	"user" text PRIMARY KEY NOT NULL,
	"history" boolean DEFAULT true NOT NULL,
	"disabled" boolean DEFAULT false NOT NULL,
	"restricted" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" text NOT NULL,
	"nonce" uuid NOT NULL,
	"feature" text NOT NULL,
	"status" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_owner_nonce_unique" UNIQUE("owner","nonce")
);
--> statement-breakpoint
CREATE TABLE "viva_answers" (
	"session" uuid NOT NULL,
	"position" integer NOT NULL,
	"answer" text,
	"feedback" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "viva_answers_session_position_pk" PRIMARY KEY("session","position")
);
--> statement-breakpoint
CREATE TABLE "viva_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"set" uuid NOT NULL,
	"position" integer NOT NULL,
	"content" jsonb NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"study" text DEFAULT 'new' NOT NULL,
	"notes" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "viva_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" text NOT NULL,
	"project" uuid,
	"title" text NOT NULL,
	"questions" jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"timer_minutes" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "viva_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" text NOT NULL,
	"project" uuid,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_ai_conversations_id_fk" FOREIGN KEY ("conversation") REFERENCES "public"."ai_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_preferences" ADD CONSTRAINT "ai_preferences_user_users_id_fk" FOREIGN KEY ("user") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viva_answers" ADD CONSTRAINT "viva_answers_session_viva_sessions_id_fk" FOREIGN KEY ("session") REFERENCES "public"."viva_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viva_questions" ADD CONSTRAINT "viva_questions_set_viva_sets_id_fk" FOREIGN KEY ("set") REFERENCES "public"."viva_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viva_sessions" ADD CONSTRAINT "viva_sessions_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viva_sessions" ADD CONSTRAINT "viva_sessions_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viva_sets" ADD CONSTRAINT "viva_sets_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viva_sets" ADD CONSTRAINT "viva_sets_project_projects_id_fk" FOREIGN KEY ("project") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_conversations_owner_updated_at_index" ON "ai_conversations" USING btree ("owner","updated_at");--> statement-breakpoint
CREATE INDEX "ai_messages_conversation_created_at_id_index" ON "ai_messages" USING btree ("conversation","created_at","id");--> statement-breakpoint
CREATE INDEX "ai_usage_owner_created_at_index" ON "ai_usage" USING btree ("owner","created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_created_at_status_index" ON "ai_usage" USING btree ("created_at","status");--> statement-breakpoint
CREATE INDEX "viva_questions_set_position_index" ON "viva_questions" USING btree ("set","position");--> statement-breakpoint
CREATE INDEX "viva_sessions_owner_created_at_index" ON "viva_sessions" USING btree ("owner","created_at");--> statement-breakpoint
CREATE INDEX "viva_sets_owner_created_at_index" ON "viva_sets" USING btree ("owner","created_at");