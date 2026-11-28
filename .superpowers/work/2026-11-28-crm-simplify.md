# Working plan — CRM simplification round (2026-11-28)
Spec: docs/prd.md (target state). Ledger lines appended below as steps complete.

Decisions (user, 2026-11-28):
- Pipeline tab folds into Projects page (relationship filters/flags there); summary lives in Insights > Pipeline (later central dashboard).
- Lead status gets a Lead type system field (Lead / Pursuit, values renamable).
- Remove organisation unit types; remove journey stages (replaced by relationship-level history).
- Relationship (0-5) and Importance (0-5) = required system fields on people AND organisations (orgs set their own, not aggregated). Level names editable (6 fixed values). They form the influence map.
- Remove Scoring tab/model, tiers, score snapshots, project value scale (custom field if wanted).
- Remove CRM Settings tab; defaults under the hood (DEFAULT_CRM_SETTINGS).
- Fields admin: System fields (always exist, values editable): Tags, Touchpoint types, Relationship levels, Importance levels, Lead types, Playbook sections. Custom fields (create/archive/delete): single|multi, applies to people/orgs/projects/touchpoints, filter/cards/report/inherit flags. Seed Market, Archetype, Leadership level as custom fields.
- Tag icons on people/org/project cards with hover names; tag names max 20 chars.
- Insights sub-pages: Overview, Relationships, Activity, Pipeline (+ breakdown by custom field).
- docs/ reset: PRD, user stories, features (old superpowers docs remain in git history).

Steps:
1 docs  2 levels+journey+settings removal  3 unit types removal  4 custom fields + Admin Fields
5 projects pipeline + lead type  6 insights sub-pages  7 tag icons + 20 chars  8 verify/review/docs
Step 2+3 done: levels/history, journey+scoring+unit types+settings removed — commit 216afad, tests 233/233, build ok
Step 4+6 done: custom fields + Admin Fields + Insights sub-pages — 733a310, tests 255/255
Step 5+7 done: Projects pipeline filters, lead type, tags on cards, touchpoint tags/fields — 4315a6a, tests 256/256
