CREATE TABLE "hardware" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"serial_number" text,
	"condition" text NOT NULL,
	"office_id" text NOT NULL,
	"assigned_to" text,
	"purchase_date" date,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leave_allowance" (
	"staff_id" text NOT NULL,
	"year" integer NOT NULL,
	"base" numeric NOT NULL,
	"brought" numeric DEFAULT 0 NOT NULL,
	"sold" numeric DEFAULT 0 NOT NULL,
	"carry_over" numeric DEFAULT 0 NOT NULL,
	CONSTRAINT "leave_allowance_staff_id_year_pk" PRIMARY KEY("staff_id","year")
);
--> statement-breakpoint
CREATE TABLE "leave_request" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"total_hours" numeric NOT NULL,
	"leave_type" text NOT NULL,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "office" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"region_id" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_expense" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"description" text NOT NULL,
	"amount" numeric NOT NULL,
	"date" date NOT NULL,
	"category" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quote_group" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quote_template" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"content" jsonb NOT NULL,
	"default_contingency_percent" numeric DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quote_version" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"date_created" date NOT NULL,
	"external_levy_percent" numeric,
	"content" jsonb NOT NULL,
	CONSTRAINT "quote_version_groupId_version_unique" UNIQUE("group_id","version")
);
--> statement-breakpoint
CREATE TABLE "role" (
	"id" text PRIMARY KEY NOT NULL,
	"role_name" text NOT NULL,
	"band" text NOT NULL,
	"rates" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"effective_date" date NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "default_uplift_multiplier" numeric DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "is_external" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "briefing_notes" text;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "closeout_notes" text;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "closure_reason" text;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "avatar_url" text;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "team_id" text;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "office_id" text;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "line_manager_id" text;--> statement-breakpoint
ALTER TABLE "hardware" ADD CONSTRAINT "hardware_office_id_office_id_fk" FOREIGN KEY ("office_id") REFERENCES "public"."office"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hardware" ADD CONSTRAINT "hardware_assigned_to_staff_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_allowance" ADD CONSTRAINT "leave_allowance_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "office" ADD CONSTRAINT "office_region_id_region_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."region"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_expense" ADD CONSTRAINT "project_expense_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_group" ADD CONSTRAINT "quote_group_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_version" ADD CONSTRAINT "quote_version_group_id_quote_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."quote_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hardware_assigned_to_index" ON "hardware" USING btree ("assigned_to");--> statement-breakpoint
CREATE INDEX "hardware_office_id_index" ON "hardware" USING btree ("office_id");--> statement-breakpoint
CREATE INDEX "leave_request_staff_id_start_date_index" ON "leave_request" USING btree ("staff_id","start_date");--> statement-breakpoint
CREATE INDEX "office_region_id_index" ON "office" USING btree ("region_id");--> statement-breakpoint
CREATE INDEX "project_expense_project_id_index" ON "project_expense" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "quote_group_project_id_index" ON "quote_group" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "quote_version_group_id_index" ON "quote_version" USING btree ("group_id");--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_office_id_office_id_fk" FOREIGN KEY ("office_id") REFERENCES "public"."office"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_line_manager_id_staff_id_fk" FOREIGN KEY ("line_manager_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_team_id_index" ON "staff" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "staff_office_id_index" ON "staff" USING btree ("office_id");--> statement-breakpoint
CREATE INDEX "staff_line_manager_id_index" ON "staff" USING btree ("line_manager_id");