# AgencyOS: feature catalogue

Status: **Built** (in the app), **Next** (this round), **Future** (wanted, not scheduled).

## CRM: organisations

| Feature                                                                                                                     | Status         | Notes                                         |
| --------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------- |
| Organisation tree of any depth, internal/external inherited from the top level                                              | Built          |                                               |
| Organisation card grid with a "Structure" tree view, search at any depth                                                    | Built          |                                               |
| Organisation page: roll-up stat cards, projects, touchpoints, people, main contacts, account map, details, sub-units, links | Built          | Header stays on one line on standard monitors |
| Sector and region inherited down the tree                                                                                   | Built          |                                               |
| Archive and restore                                                                                                         | Built          |                                               |
| Level of relationship and level of importance (0–5), set per organisation                                                   | Next           | Required; not calculated from people          |
| Organisation unit types                                                                                                     | Removed (next) | Level shown by tree position                  |
| Score panel and score history                                                                                               | Removed (next) | Replaced by level history                     |

## CRM: people

| Feature                                                                                       | Status         | Notes                   |
| --------------------------------------------------------------------------------------------- | -------------- | ----------------------- |
| Person record: organisation, title, contacts, primary and secondary owners, contact frequency | Built          |                         |
| Playbook, connections, links, role history                                                    | Built          |                         |
| Cards (default) and list views                                                                | Built          |                         |
| Archive and restore                                                                           | Built          |                         |
| Required level of relationship and level of importance with Admin-defined names               | Next           | Forms the influence map |
| Level history (who, when, from, to, touchpoint)                                               | Next           | Replaces journey stages |
| Journey stages and stage history                                                              | Removed (next) |                         |
| Tiers from a 4-factor influence score                                                         | Removed (next) |                         |

## CRM: touchpoints

| Feature                                                      | Status | Notes                  |
| ------------------------------------------------------------ | ------ | ---------------------- |
| Quick log from the sidebar or any record, someone-new inline | Built  |                        |
| Next steps with owner and due date; reminders                | Built  |                        |
| Read-only touchpoint view with "Add an update"               | Built  |                        |
| Touchpoints list with filters                                | Built  |                        |
| Relationship level changes from a touchpoint                 | Next   | Replaces stage changes |
| Tags and custom fields on touchpoints                        | Next   |                        |

## Projects and pipeline

| Feature                                                                                                                                      | Status         | Notes                             |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------- |
| Projects from Lead to Closed (Won / Lost / Cancelled) with quotes, budgets, expenses, resourcing                                             | Built          |                                   |
| Relationships section on each project: people, involved date, strategic value, lead, external reference, tags, next step, touchpoint history | Built          |                                   |
| Influenced and single-threaded flags                                                                                                         | Built          |                                   |
| Opportunities as a separate record                                                                                                           | Removed        | Merged into projects              |
| CRM Pipeline tab                                                                                                                             | Removed (next) | Replaced by Projects page filters |
| Projects page relationship filters and flags                                                                                                 | Next           |                                   |
| Lead type (Lead / Pursuit) at Lead status                                                                                                    | Next           | Renamable system field            |
| Project value score                                                                                                                          | Removed (next) | Use a custom field if needed      |

## Insights

| Feature                                                                   | Status | Notes                            |
| ------------------------------------------------------------------------- | ------ | -------------------------------- |
| KPIs, activity by team member, overdue next steps, top organisations      | Built  |                                  |
| Relationship cover for people and organisations, with overdue-only switch | Built  |                                  |
| Sub-pages: Overview, Relationships, Activity, Pipeline                    | Next   | Filters kept across sub-pages    |
| Influence map: importance × relationship                                  | Next   | Replaces scoring-model axes      |
| People by relationship level, and movement in the period                  | Next   | Replaces the journey funnel      |
| Breakdown by any reportable custom field                                  | Next   | Replaces "touchpoints by market" |
| Lead vs Pursuit split                                                     | Next   |                                  |
| Saved views                                                               | Future |                                  |

## Admin

| Feature                                                                                              | Status         | Notes                                                                                         |
| ---------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| Teams, Staff, Roles, Locations, Sectors, Permissions                                                 | Built          | Roles next to Staff; Locations next to Sectors                                                |
| Fields: system fields with editable values                                                           | Next           | Tags, touchpoint types, relationship levels, importance levels, lead types, playbook sections |
| Fields: custom fields (single/multiple choice, applies to, required, filter, cards, report, inherit) | Next           | Market, Archetype, Leadership level seeded as examples                                        |
| Tag names limited to 20 characters                                                                   | Next           |                                                                                               |
| Tag icons on people, organisation and project cards, with names on hover                             | Next           |                                                                                               |
| Lists tab, Scoring tab, Settings tab                                                                 | Removed (next) | Settings use fixed defaults for now                                                           |

## Platform

| Feature                                                               | Status | Notes                       |
| --------------------------------------------------------------------- | ------ | --------------------------- |
| Debug sign-in accounts (dev only, gated by an env variable)           | Built  |                             |
| Dev overlay: reset the database with fictional sample data            | Built  |                             |
| Unit tests for pure logic and seed integrity (Vitest)                 | Built  |                             |
| Central dashboard combining CRM and delivery                          | Future |                             |
| World map of relationships                                            | Future |                             |
| Connectors: other CRM, Monday.com, Excel (external IDs as references) | Future |                             |
| CRM permissions and Firestore rules                                   | Future | Must land before production |
| Email digests of reminders                                            | Future |                             |
| Number, date, text and stage custom field types                       | Future |                             |

## Known issues and backlog

From the CRM code review. None of these block the pilot.

- Archived settings values (e.g. a touchpoint type) show their name with no "(archived)" mark.
- The organisation picker's search isn't accent-insensitive, and can't match a unit's name together with its parent's.
- The on-time next-step KPI compares a UTC completion date with a local due date.
- Touchpoint edit and delete use the create/edit permission; there's no separate delete permission. This belongs with the permissions work.
- Archived sub-units are counted differently on cards, roll-ups and timelines.
- The organisation page's touchpoint count includes touchpoints about its people that were logged against other units.
- People with identical levels sit on top of each other on the influence map. Needs jitter or stack counts.
- Future-dated touchpoints count as the last contact and show as "Today".
- "Today" is fixed when a page loads, so overdue states go stale across midnight.
- CRM global search appears only on list pages.
- Projects search ignores the parent organisation's name.
- Roles with touchpoint access but no CRM access have no menu route to Touchpoints.
- The organisation label isn't pluralised properly.
- Performance at scale (tens of thousands of people) hasn't been measured.
- Saved links aren't re-checked for safe schemes when shown.
