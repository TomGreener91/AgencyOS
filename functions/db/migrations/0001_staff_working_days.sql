ALTER TABLE "staff" ADD COLUMN "working_days" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "end_date" date;