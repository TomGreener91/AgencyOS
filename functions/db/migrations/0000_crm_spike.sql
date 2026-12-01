CREATE TABLE "action" (
	"id" text PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"due_date" date NOT NULL,
	"owner_id" text NOT NULL,
	"completed_at" timestamp with time zone,
	"touchpoint_id" text,
	"organisation_id" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "action_person" (
	"action_id" text NOT NULL,
	"person_id" text NOT NULL,
	CONSTRAINT "action_person_action_id_person_id_pk" PRIMARY KEY("action_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "allocation" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"staff_id" text NOT NULL,
	"hours" numeric NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" text,
	"billable_type" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "config_item" (
	"id" text PRIMARY KEY NOT NULL,
	"list" text NOT NULL,
	"name" text NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"color" text,
	"icon" text,
	"description" text,
	"parent_id" text,
	"attrs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_field" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"applies_to" text[] NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"filterable" boolean DEFAULT false NOT NULL,
	"show_on_cards" boolean DEFAULT false NOT NULL,
	"reportable" boolean DEFAULT false NOT NULL,
	"inherit_in_tree" boolean DEFAULT false NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_field_option" (
	"id" text PRIMARY KEY NOT NULL,
	"field_id" text NOT NULL,
	"name" text NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"color" text,
	"icon" text,
	"description" text,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organisation" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"parent_id" text,
	"relationship" text DEFAULT 'external' NOT NULL,
	"status" text,
	"sector_id" text,
	"region_id" text,
	"contact_email" text,
	"phone" text,
	"website" text,
	"headquarters" text,
	"relationship_level" integer,
	"importance_level" integer,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organisation_field_answer" (
	"record_id" text NOT NULL,
	"option_id" text NOT NULL,
	CONSTRAINT "organisation_field_answer_record_id_option_id_pk" PRIMARY KEY("record_id","option_id")
);
--> statement-breakpoint
CREATE TABLE "organisation_owner" (
	"organisation_id" text NOT NULL,
	"staff_id" text NOT NULL,
	CONSTRAINT "organisation_owner_organisation_id_staff_id_pk" PRIMARY KEY("organisation_id","staff_id")
);
--> statement-breakpoint
CREATE TABLE "organisation_tag" (
	"organisation_id" text NOT NULL,
	"tag_id" text NOT NULL,
	CONSTRAINT "organisation_tag_organisation_id_tag_id_pk" PRIMARY KEY("organisation_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "permission" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"access" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" text PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"organisation_id" text NOT NULL,
	"is_main_contact" boolean DEFAULT false NOT NULL,
	"job_title" text,
	"email" text,
	"phone" text,
	"profile_url" text,
	"region_id" text,
	"owner_id" text,
	"cadence" text,
	"relationship_level" integer,
	"importance_level" integer,
	"playbook" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person_connection" (
	"person_id" text NOT NULL,
	"other_id" text NOT NULL,
	"type" text NOT NULL,
	"note" text,
	CONSTRAINT "person_connection_person_id_other_id_type_pk" PRIMARY KEY("person_id","other_id","type")
);
--> statement-breakpoint
CREATE TABLE "person_field_answer" (
	"record_id" text NOT NULL,
	"option_id" text NOT NULL,
	CONSTRAINT "person_field_answer_record_id_option_id_pk" PRIMARY KEY("record_id","option_id")
);
--> statement-breakpoint
CREATE TABLE "person_sector" (
	"person_id" text NOT NULL,
	"sector_id" text NOT NULL,
	CONSTRAINT "person_sector_person_id_sector_id_pk" PRIMARY KEY("person_id","sector_id")
);
--> statement-breakpoint
CREATE TABLE "person_supporting_owner" (
	"person_id" text NOT NULL,
	"staff_id" text NOT NULL,
	CONSTRAINT "person_supporting_owner_person_id_staff_id_pk" PRIMARY KEY("person_id","staff_id")
);
--> statement-breakpoint
CREATE TABLE "person_tag" (
	"person_id" text NOT NULL,
	"tag_id" text NOT NULL,
	CONSTRAINT "person_tag_person_id_tag_id_pk" PRIMARY KEY("person_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "project" (
	"id" text PRIMARY KEY NOT NULL,
	"organisation_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" text NOT NULL,
	"start_date" date,
	"due_date" date,
	"estimated_budget_value" numeric,
	"involved_at" date,
	"strategic_value" text,
	"lead_staff_id" text,
	"closure_type" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_field_answer" (
	"record_id" text NOT NULL,
	"option_id" text NOT NULL,
	CONSTRAINT "project_field_answer_record_id_option_id_pk" PRIMARY KEY("record_id","option_id")
);
--> statement-breakpoint
CREATE TABLE "project_person" (
	"project_id" text NOT NULL,
	"person_id" text NOT NULL,
	CONSTRAINT "project_person_project_id_person_id_pk" PRIMARY KEY("project_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "region" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sector" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" text PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"auth_uid" text,
	"job_title" text,
	"archived" boolean DEFAULT false NOT NULL,
	CONSTRAINT "staff_email_unique" UNIQUE("email"),
	CONSTRAINT "staff_authUid_unique" UNIQUE("auth_uid")
);
--> statement-breakpoint
CREATE TABLE "staff_permission" (
	"staff_id" text NOT NULL,
	"permission_id" text NOT NULL,
	CONSTRAINT "staff_permission_staff_id_permission_id_pk" PRIMARY KEY("staff_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "staff_rate" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"effective_date" date NOT NULL,
	"hourly_rate" numeric NOT NULL,
	"weekly_capacity" numeric NOT NULL,
	"target_utilization" numeric
);
--> statement-breakpoint
CREATE TABLE "timesheet" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"staff_id" text NOT NULL,
	"date" date NOT NULL,
	"hours_logged" numeric NOT NULL
);
--> statement-breakpoint
CREATE TABLE "touchpoint" (
	"id" text PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"type_id" text,
	"subject" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"organisation_id" text NOT NULL,
	"external_attendee_names" text[] DEFAULT '{}' NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"alert_acknowledged" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "touchpoint_field_answer" (
	"record_id" text NOT NULL,
	"option_id" text NOT NULL,
	CONSTRAINT "touchpoint_field_answer_record_id_option_id_pk" PRIMARY KEY("record_id","option_id")
);
--> statement-breakpoint
CREATE TABLE "touchpoint_person" (
	"touchpoint_id" text NOT NULL,
	"person_id" text NOT NULL,
	CONSTRAINT "touchpoint_person_touchpoint_id_person_id_pk" PRIMARY KEY("touchpoint_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "touchpoint_project" (
	"touchpoint_id" text NOT NULL,
	"project_id" text NOT NULL,
	"discussed" boolean DEFAULT false NOT NULL,
	"shown" boolean DEFAULT false NOT NULL,
	CONSTRAINT "touchpoint_project_touchpoint_id_project_id_pk" PRIMARY KEY("touchpoint_id","project_id")
);
--> statement-breakpoint
CREATE TABLE "touchpoint_staff" (
	"touchpoint_id" text NOT NULL,
	"staff_id" text NOT NULL,
	CONSTRAINT "touchpoint_staff_touchpoint_id_staff_id_pk" PRIMARY KEY("touchpoint_id","staff_id")
);
--> statement-breakpoint
CREATE TABLE "touchpoint_tag" (
	"touchpoint_id" text NOT NULL,
	"tag_id" text NOT NULL,
	CONSTRAINT "touchpoint_tag_touchpoint_id_tag_id_pk" PRIMARY KEY("touchpoint_id","tag_id")
);
--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_owner_id_staff_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_touchpoint_id_touchpoint_id_fk" FOREIGN KEY ("touchpoint_id") REFERENCES "public"."touchpoint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_created_by_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_person" ADD CONSTRAINT "action_person_action_id_action_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."action"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_person" ADD CONSTRAINT "action_person_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation" ADD CONSTRAINT "allocation_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "config_item" ADD CONSTRAINT "config_item_parent_id_config_item_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."config_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_field_option" ADD CONSTRAINT "custom_field_option_field_id_custom_field_id_fk" FOREIGN KEY ("field_id") REFERENCES "public"."custom_field"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation" ADD CONSTRAINT "organisation_parent_id_organisation_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."organisation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation" ADD CONSTRAINT "organisation_sector_id_sector_id_fk" FOREIGN KEY ("sector_id") REFERENCES "public"."sector"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation" ADD CONSTRAINT "organisation_region_id_region_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."region"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_field_answer" ADD CONSTRAINT "organisation_field_answer_record_id_organisation_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_field_answer" ADD CONSTRAINT "organisation_field_answer_option_id_custom_field_option_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."custom_field_option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_owner" ADD CONSTRAINT "organisation_owner_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_owner" ADD CONSTRAINT "organisation_owner_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_tag" ADD CONSTRAINT "organisation_tag_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_tag" ADD CONSTRAINT "organisation_tag_tag_id_config_item_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."config_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_region_id_region_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."region"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_owner_id_staff_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_created_by_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_connection" ADD CONSTRAINT "person_connection_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_connection" ADD CONSTRAINT "person_connection_other_id_person_id_fk" FOREIGN KEY ("other_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_field_answer" ADD CONSTRAINT "person_field_answer_record_id_person_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_field_answer" ADD CONSTRAINT "person_field_answer_option_id_custom_field_option_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."custom_field_option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_sector" ADD CONSTRAINT "person_sector_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_sector" ADD CONSTRAINT "person_sector_sector_id_sector_id_fk" FOREIGN KEY ("sector_id") REFERENCES "public"."sector"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_supporting_owner" ADD CONSTRAINT "person_supporting_owner_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_supporting_owner" ADD CONSTRAINT "person_supporting_owner_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_tag" ADD CONSTRAINT "person_tag_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_tag" ADD CONSTRAINT "person_tag_tag_id_config_item_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."config_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_lead_staff_id_staff_id_fk" FOREIGN KEY ("lead_staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_field_answer" ADD CONSTRAINT "project_field_answer_record_id_project_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_field_answer" ADD CONSTRAINT "project_field_answer_option_id_custom_field_option_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."custom_field_option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_person" ADD CONSTRAINT "project_person_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_person" ADD CONSTRAINT "project_person_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_permission" ADD CONSTRAINT "staff_permission_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_permission" ADD CONSTRAINT "staff_permission_permission_id_permission_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permission"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_rate" ADD CONSTRAINT "staff_rate_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet" ADD CONSTRAINT "timesheet_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet" ADD CONSTRAINT "timesheet_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint" ADD CONSTRAINT "touchpoint_type_id_config_item_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."config_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint" ADD CONSTRAINT "touchpoint_organisation_id_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint" ADD CONSTRAINT "touchpoint_created_by_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_field_answer" ADD CONSTRAINT "touchpoint_field_answer_record_id_touchpoint_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."touchpoint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_field_answer" ADD CONSTRAINT "touchpoint_field_answer_option_id_custom_field_option_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."custom_field_option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_person" ADD CONSTRAINT "touchpoint_person_touchpoint_id_touchpoint_id_fk" FOREIGN KEY ("touchpoint_id") REFERENCES "public"."touchpoint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_person" ADD CONSTRAINT "touchpoint_person_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_project" ADD CONSTRAINT "touchpoint_project_touchpoint_id_touchpoint_id_fk" FOREIGN KEY ("touchpoint_id") REFERENCES "public"."touchpoint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_project" ADD CONSTRAINT "touchpoint_project_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_staff" ADD CONSTRAINT "touchpoint_staff_touchpoint_id_touchpoint_id_fk" FOREIGN KEY ("touchpoint_id") REFERENCES "public"."touchpoint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_staff" ADD CONSTRAINT "touchpoint_staff_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_tag" ADD CONSTRAINT "touchpoint_tag_touchpoint_id_touchpoint_id_fk" FOREIGN KEY ("touchpoint_id") REFERENCES "public"."touchpoint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "touchpoint_tag" ADD CONSTRAINT "touchpoint_tag_tag_id_config_item_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."config_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "action_touchpoint_id_index" ON "action" USING btree ("touchpoint_id");--> statement-breakpoint
CREATE INDEX "action_owner_id_due_date_index" ON "action" USING btree ("owner_id","due_date");--> statement-breakpoint
CREATE INDEX "action_organisation_id_due_date_index" ON "action" USING btree ("organisation_id","due_date");--> statement-breakpoint
CREATE INDEX "action_person_person_id_index" ON "action_person" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "allocation_staff_id_start_date_index" ON "allocation" USING btree ("staff_id","start_date");--> statement-breakpoint
CREATE INDEX "config_item_list_order_index" ON "config_item" USING btree ("list","order");--> statement-breakpoint
CREATE INDEX "custom_field_option_field_id_index" ON "custom_field_option" USING btree ("field_id");--> statement-breakpoint
CREATE INDEX "organisation_parent_id_index" ON "organisation" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "organisation_field_answer_option_id_index" ON "organisation_field_answer" USING btree ("option_id");--> statement-breakpoint
CREATE INDEX "person_organisation_id_index" ON "person" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "person_owner_id_index" ON "person" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "person_field_answer_option_id_index" ON "person_field_answer" USING btree ("option_id");--> statement-breakpoint
CREATE INDEX "project_organisation_id_index" ON "project" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "project_field_answer_option_id_index" ON "project_field_answer" USING btree ("option_id");--> statement-breakpoint
CREATE INDEX "project_person_person_id_index" ON "project_person" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "staff_rate_staff_id_effective_date_index" ON "staff_rate" USING btree ("staff_id","effective_date");--> statement-breakpoint
CREATE INDEX "timesheet_staff_id_date_index" ON "timesheet" USING btree ("staff_id","date");--> statement-breakpoint
CREATE INDEX "touchpoint_organisation_id_date_index" ON "touchpoint" USING btree ("organisation_id","date");--> statement-breakpoint
CREATE INDEX "touchpoint_date_index" ON "touchpoint" USING btree ("date");--> statement-breakpoint
CREATE INDEX "touchpoint_field_answer_option_id_index" ON "touchpoint_field_answer" USING btree ("option_id");--> statement-breakpoint
CREATE INDEX "touchpoint_person_person_id_index" ON "touchpoint_person" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "touchpoint_project_project_id_index" ON "touchpoint_project" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "touchpoint_staff_staff_id_index" ON "touchpoint_staff" USING btree ("staff_id");