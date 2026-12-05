CREATE TABLE "rate_limit_windows" (
	"actor" text NOT NULL,
	"operation" text NOT NULL,
	"bucket" timestamp with time zone NOT NULL,
	"used" integer NOT NULL,
	CONSTRAINT "rate_limit_windows_actor_operation_pk" PRIMARY KEY("actor","operation")
);
--> statement-breakpoint
ALTER TABLE "rate_limit_windows" ADD CONSTRAINT "rate_limit_windows_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;