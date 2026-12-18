CREATE TABLE "app_setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
UPDATE "permission"
SET "access" = (
	("access" - 'touchpoints')
	|| CASE
		WHEN COALESCE(("access"->'touchpoints'->>'enabled')::boolean, false) THEN
			jsonb_build_object(
				'crm',
				jsonb_build_object(
					'enabled', true,
					'actions',
					COALESCE("access"->'crm'->'actions', '{}'::jsonb)
						|| jsonb_build_object('view', true)
						|| CASE
							WHEN COALESCE(("access"->'touchpoints'->'actions'->>'create')::boolean, false)
								OR COALESCE(("access"->'touchpoints'->'actions'->>'edit')::boolean, false)
							THEN jsonb_build_object('log_activity', true)
							ELSE '{}'::jsonb
						END
				)
			)
		ELSE '{}'::jsonb
	END
)
WHERE "access" ? 'touchpoints';
