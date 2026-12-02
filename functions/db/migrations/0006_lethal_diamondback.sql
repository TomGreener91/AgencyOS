DROP INDEX "touchpoint_date_index";--> statement-breakpoint
CREATE INDEX "touchpoint_date_created_at_id_index" ON "touchpoint" USING btree ("date","created_at","id");