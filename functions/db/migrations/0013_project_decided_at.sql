ALTER TABLE "project" ADD COLUMN "decided_at" timestamp with time zone;--> statement-breakpoint
-- Projects already won or lost have no recorded decision day: their start date (or creation) stands in.
UPDATE "project" SET "decided_at" = coalesce("start_date"::timestamptz, "created_at")
WHERE "status" NOT IN ('Lead', 'Quoting', 'With Client');
