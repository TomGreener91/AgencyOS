# Postgres Data Model

The map of every table in the AgencyOS Postgres database: what each holds, how the tables link, and where new data belongs. The schema lives in `functions/src/db/schema.ts` (Drizzle ORM). Change it there, then run `npm run db:generate` in `functions/`. Never edit the generated SQL in `functions/db/migrations/` by hand.

Keep this file current in the same commit as any change to a table or column. The design is in [the migration spec](superpowers/specs/2026-12-01-postgres-migration-design.md). Firestore is gone: Postgres holds all of the app's data. How the CRM reads and writes its tables, with the access each CRM route needs, is in [crm-data-reference.md](crm-data-reference.md), and every other route is in [api-reference.md](api-reference.md).

## Rules

- **Ids are strings** (`pp_riv_1`), so seed data and links keep working.
- **None is `null`.** The sample data uses `''` for some references and dates; the seed converts them.
- **Each fact is stored once.** Records point at each other by id, lists of ids are join tables, and nothing is derived. Totals, "influenced" flags and last-touched dates are queries.
- **`jsonb` only for data that is shown, never queried:** quote content, role rates, permission access, links, playbooks.
- **Column names are `snake_case`** in the database and `camelCase` in the schema.

## Structure

```mermaid
erDiagram
  region ||--o{ office : has
  office ||--o{ staff : "works in"
  team ||--o{ staff : has
  staff |o--o{ staff : "line manager"
  staff ||--o{ staff_permission : has
  permission ||--o{ staff_permission : grants
  staff ||--o{ staff_rate : "paid at"
  staff ||--o{ leave_request : requests
  staff ||--o{ leave_allowance : "allowed"
  office ||--o{ hardware : holds
  staff |o--o{ hardware : "assigned to"

  sector ||--o{ organisation : classifies
  region ||--o{ organisation : locates
  organisation |o--o{ organisation : "parent of"
  organisation ||--o{ organisation_owner : "owned by"
  staff ||--o{ organisation_owner : owns
  organisation ||--o{ organisation_tag : tagged
  config_item ||--o{ organisation_tag : tag

  organisation ||--o{ person : employs
  staff |o--o{ person : owns
  region |o--o{ person : locates
  person ||--o{ person_supporting_owner : has
  staff ||--o{ person_supporting_owner : supports
  person ||--o{ person_sector : in
  sector ||--o{ person_sector : groups
  person ||--o{ person_tag : tagged
  config_item ||--o{ person_tag : tag
  person ||--o{ person_connection : knows

  organisation ||--o{ touchpoint : "talked with"
  config_item |o--o{ touchpoint : "type"
  touchpoint ||--o{ touchpoint_person : includes
  person ||--o{ touchpoint_person : attends
  touchpoint ||--o{ touchpoint_staff : includes
  staff ||--o{ touchpoint_staff : attends
  touchpoint ||--o{ touchpoint_project : mentions
  project ||--o{ touchpoint_project : "mentioned in"
  touchpoint ||--o{ touchpoint_tag : tagged
  config_item ||--o{ touchpoint_tag : tag

  organisation ||--o{ action : about
  staff ||--o{ action : owns
  touchpoint |o--o{ action : "came from"
  action ||--o{ action_person : involves
  person ||--o{ action_person : "involved in"

  custom_field ||--o{ custom_field_option : offers
  custom_field_option ||--o{ person_field_answer : answers
  custom_field_option ||--o{ organisation_field_answer : answers
  custom_field_option ||--o{ project_field_answer : answers
  custom_field_option ||--o{ touchpoint_field_answer : answers
  person ||--o{ person_field_answer : has
  organisation ||--o{ organisation_field_answer : has
  project ||--o{ project_field_answer : has
  touchpoint ||--o{ touchpoint_field_answer : has

  organisation ||--o{ project : commissions
  staff |o--o{ project : leads
  project ||--o{ project_person : involves
  person ||--o{ project_person : "involved in"
  project ||--o{ project_tag : tagged
  config_item ||--o{ project_tag : tag
  project ||--o{ quote_group : quoted
  quote_group ||--o{ quote_version : versions
  project ||--o{ project_expense : spends
  project |o--o{ allocation : "booked on"
  staff ||--o{ allocation : booked
  project ||--o{ timesheet : "logged on"
  staff ||--o{ timesheet : logs
```

`quote_template` and `role` have no links to other tables (quote content refers to roles by id inside its `jsonb`). `config_item.parent_id` points back at `config_item`.

## Tables

### Team, settings and assets

| Table              | Holds                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| `staff`            | A person on the team: name, unique email, `auth_uid`, team, office, line manager, working days, dates.     |
| `staff_permission` | Which permission sets a staff member has.                                                                  |
| `permission`       | A named permission set; `access` (jsonb) holds the per-module switches; `archived` hides it from pickers.  |
| `staff_rate`       | Hourly rate, weekly capacity and target utilisation, by effective date (was `staff/history`).              |
| `leave_request`    | One leave request: dates, hours, type, status.                                                             |
| `leave_allowance`  | A staff member's leave hours for one year: base, brought forward, sold, carry over.                        |
| `team`             | Teams staff belong to.                                                                                     |
| `office`           | Offices, each in a region.                                                                                 |
| `region`           | Regions for offices, organisations and people.                                                             |
| `sector`           | Sectors for organisations and people.                                                                      |
| `role`             | A job role and band; `rates` (jsonb) holds `hourlyRate` and `dailyRate`, in force from `effective_date`.   |
| `config_item`      | Items of the system lists: touchpoint types, levels, playbook sections, tag groups and tags.               |
| `hardware`         | A device: type, serial number, condition, office, who it is assigned to.                                   |
| `sample_data`      | One row when the database holds the fictional sample data; seeding refuses a database with staff but none. |

### CRM

| Table                                                                                                 | Holds                                                                      |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `organisation`                                                                                        | A company or a unit inside one (`parent_id` forms the tree).               |
| `organisation_owner`, `organisation_tag`                                                              | Staff who own an organisation; its tags.                                   |
| `person`                                                                                              | A contact at an organisation.                                              |
| `person_supporting_owner`, `person_sector`, `person_tag`, `person_connection`                         | Extra owners, sectors, tags, and links to other people.                    |
| `touchpoint`                                                                                          | A meeting, call or message with an organisation.                           |
| `touchpoint_person`, `touchpoint_staff`, `touchpoint_project`, `touchpoint_tag`                       | Who attended, projects discussed or shown, tags.                           |
| `action`                                                                                              | A follow-up with an owner and due date; open while `completed_at` is null. |
| `action_person`                                                                                       | People an action involves.                                                 |
| `custom_field`, `custom_field_option`                                                                 | Admin-defined fields and their options.                                    |
| `person_field_answer`, `organisation_field_answer`, `project_field_answer`, `touchpoint_field_answer` | One row per chosen option, so Insights can group by it.                    |

### Projects and quotes

The Projects module saves these tables through `/projects` and `/quotes`. The CRM reads `project` and its quotes (for `approvedRevenue`) and saves a project's relationship fields.

| Table             | Holds                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `project`         | A project: status, dates, budget, uplift, levy flag, colour, notes, closure fields, lead.                                                          |
| `project_person`  | People involved in a project.                                                                                                                      |
| `project_tag`     | A project's tags.                                                                                                                                  |
| `quote_group`     | One quote for a project; its versions share the group.                                                                                             |
| `quote_version`   | A numbered version of a quote. `content` (jsonb) is one snapshot of sections, items, percentage items, expenses and config.                        |
| `quote_template`  | A reusable quote layout, with its default contingency.                                                                                             |
| `project_expense` | An actual expense booked against a project.                                                                                                        |
| `allocation`      | Hours booked for a staff member over a date range; `project_id` is null for internal time. Indexed by (`staff_id`, `start_date`) and `project_id`. |
| `timesheet`       | Hours logged by a staff member on a project on a day.                                                                                              |

## Owner routes and access

Each table is written by one route group, and the browser reaches no table directly. `staff` means any signed-in staff member. Full route lists are in [crm-data-reference.md](crm-data-reference.md#routes-and-access) (CRM and settings) and [api-reference.md](api-reference.md) (the rest).

| Tables                                                                                                                                                         | Owner route                                   | Read access                                                                      | Write access                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `staff`, `staff_permission`, `staff_rate`                                                                                                                      | `/staff`, `/me`                               | `staff`                                                                          | `admin` `manage_staff`; avatar also `my_data` `edit_avatar`; team also `admin` `manage_teams`             |
| `leave_allowance`                                                                                                                                              | `/staff/:id/allowances/:year`, `/me`          | `staff`                                                                          | `leave` `manage_allowances` or `admin` `manage_staff`                                                     |
| `permission`                                                                                                                                                   | `/admin/permissions`                          | `staff`                                                                          | `admin` `manage_permissions`                                                                              |
| `team`                                                                                                                                                         | `/admin/teams`                                | `staff`                                                                          | `admin` `manage_teams`                                                                                    |
| `office`, `region`                                                                                                                                             | `/admin/offices`, `/admin/regions`            | `staff`                                                                          | `admin` `manage_locations`                                                                                |
| `sector`                                                                                                                                                       | `/admin/sectors`                              | `staff`                                                                          | `admin` `manage_sectors`                                                                                  |
| `role`                                                                                                                                                         | `/admin/roles`                                | `staff`                                                                          | `admin` `manage_roles`                                                                                    |
| `leave_request`                                                                                                                                                | `/leave/requests`                             | `leave` actions, or the caller's own via `my_data`                               | `leave` `request_own`, `edit_own`, `approve_reports` or `approve_everyone`                                |
| `hardware`                                                                                                                                                     | `/hardware`                                   | `hardware` `view`, or the caller's own via `my_data`                             | `hardware` `manage_inventory`, `allocate`, `checkout` or `checkin`                                        |
| `config_item`, `custom_field`, `custom_field_option`                                                                                                           | `/settings`                                   | `crm`, `touchpoints`, `admin` or `projects` `view`                               | `admin` `manage_config`                                                                                   |
| `project`, `project_person`, `project_tag`, `project_field_answer`, `project_expense`                                                                          | `/projects`, `/crm/projects/:id/relationship` | Several modules (see api-reference)                                              | `projects` `create_project` or `edit_project`; expenses and notes also `create_quote`; relationship `crm` |
| `quote_group`, `quote_version`, `quote_template`                                                                                                               | `/quotes`, `/quote-templates`                 | `projects` `view`                                                                | `projects` `create_quote` or `approve_quote` (approving: `approve_quote` only)                            |
| `allocation`                                                                                                                                                   | `/allocations`                                | `staff`                                                                          | `resources` `manage_allocations` or `manage`                                                              |
| `timesheet`                                                                                                                                                    | `/timesheets`                                 | `staff`                                                                          | Seed only                                                                                                 |
| `organisation` and its join and answer tables, `person` and its join and answer tables, `touchpoint` and its join and answer tables, `action`, `action_person` | `/crm/...`                                    | `crm` or `touchpoints` `view`; organisations also any module that lists projects | `crm` or `touchpoints` actions, as listed in the CRM reference                                            |

## Reads

Organisations, people and projects are read as the app's own records by the loaders in `functions/src/db/records/crm.ts`, behind the `GET /crm/...` routes. Join-table ids come back sorted ascending, answers as `fields: { fieldId: optionIds }`, and a column with no value is left out of the record. The values Firestore triggers used to store are computed in the query:

| Record field                                   | Computed from                                                                                                                           |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| organisation `lastTouchpointAt`                | Latest `touchpoint.date` logged against the unit, or involving a `person` whose `organisation_id` is the unit (sub-units not included). |
| person `lastTouchpointAt`, `firstTouchpointAt` | Latest and earliest date of the person's touchpoints (`touchpoint_person`).                                                             |
| person `firstMeetingAt`                        | Earliest of those whose type (`config_item`) has `attrs.countsAsMeeting = true`.                                                        |
| person `nextStepDueAt`                         | Earliest `due_date` of the person's actions (`action_person`) with `completed_at` null.                                                 |
| project `influenced`                           | `involved_at` is set and a touchpoint involving one of the project's people (`project_person`) is dated on or before it.                |
| project `approvedRevenue`                      | `calculateApprovedProjectBudget` (`src/utils/project.ts`) over the project's `Approved` quote versions, read through `quote_group`.     |
| touchpoint `hasOpenActions`                    | An `action` with this `touchpoint_id` has `completed_at` null.                                                                          |
| touchpoint `projectIds`, `shownProjectIds`     | `touchpoint_project` rows with `discussed`, and with `shown`.                                                                           |
| action `open`                                  | `completed_at` is null.                                                                                                                 |
| action `completedOnTime`                       | `completed_at` (its UTC date) is on or before `due_date`.                                                                               |
| action `touchpointSubject`                     | The linked `touchpoint.subject`.                                                                                                        |

Touchpoints and actions are read by `functions/src/db/records/activity.ts`, and timelines, counts and overdue lists by `functions/src/db/queries/activity.ts`, behind the `GET /crm/activity/...` routes. A record's units are its `organisation_id` and its people's `person.organisation_id` (`touchpoint_person`, or `action_person` for an action). A unit's scope with sub-units is its subtree from `unitSubtree`, a recursive CTE over `organisation.parent_id` with a `CYCLE` clause so a parent loop ends. Overdue lists read the partial index `action_open_due_date_index` (`due_date`, `id` where `completed_at` is null). See [crm-data-reference.md](crm-data-reference.md#postgres-api-activity).

The Touchpoints and Actions lists are read by `functions/src/db/queries/lists.ts` behind `POST /crm/lists/touchpoints` and `POST /crm/lists/actions`. Every filter and the search run in SQL (`ILIKE ... ESCAPE '\'` per word over the text with combining marks dropped; an action also matches its touchpoint's subject and its people's `full_name`), with an exact `count(*)` as the total. Touchpoints sort `date desc, created_at desc, id desc` through the index `touchpoint_date_created_at_id_index` (`date`, `created_at`, `id`), which replaced the plain `date` index. Actions sort open by `due_date, id`, then done by `completed_at desc, id`. Each page's cursor is a keyset on those columns. See [crm-data-reference.md](crm-data-reference.md#postgres-api-lists).

Each of these queries has an index test (`expectIndexScan` in `functions/test/db/explain.ts`).

The Insights activity figures are counted by `functions/src/db/queries/insights.ts` behind `POST /crm/insights/activity`, in one query of `GROUP BY`s: touchpoints per type and per staff member (`touchpoint_staff`), next steps due and on time, and touchpoints per field option. A touchpoint's field answer is its people's (`person_field_answer`), else its organisation's (`organisation_field_answer`), inherited from the nearest ancestor when `custom_field.inherit_in_tree` is set; the ancestors are walked by a recursive CTE with a `CYCLE` clause. Nothing is stored for it, so it replaces the Firestore `fieldValueKeys`, `completedOnTime` and scope fields. It has no index test: the touchpoints come through the timeline's scope rule or the `date` range, and the steps' `due_date` range across every action is not indexed. See [crm-data-reference.md](crm-data-reference.md#postgres-api-insights).

## Writes

Organisations, people and project relationships are saved by `functions/src/db/writes/crm.ts` behind the `PUT /crm/...` routes. Each save runs in one transaction: an upsert of the record's columns, then each join table (`organisation_owner`, `organisation_tag`, `person_sector`, `person_supporting_owner`, `person_tag`, `person_connection`, `project_person`, `project_tag`) and answer table is cleared for that record and re-inserted. Empty strings become null before they reach a column. A project save touches only `involved_at`, `strategic_value`, `lead_staff_id` and its sets. See [crm-data-reference.md](crm-data-reference.md#postgres-api-writes).

Touchpoints and actions are saved by `functions/src/db/writes/activity.ts` (`commitWriteSet`) behind `POST /crm/write-sets` (access `touchpoints` `create` or `edit`, at most 200 records, answers 204). One transaction: delete the listed actions, upsert each touchpoint and replace its `touchpoint_person`, `touchpoint_staff`, `touchpoint_project` (`discussed` and `shown`), `touchpoint_tag` and `touchpoint_field_answer` rows, upsert each action and replace its `action_person` rows, then delete the listed touchpoints (the foreign keys cascade their rows and actions). `action.organisation_id` is nullable: a stand-alone action may have no organisation, and is then in scope through its people's units only (the loader leaves `organisationId` out). `open`, `completed_on_time` and `has_open_actions` are never stored. See [crm-data-reference.md](crm-data-reference.md#postgres-api-writes).

The sample staff include `st_11` (`jerry@agency.com`) with `perm_projects_only`: Projects view and no CRM access, a fixture for access checks.

Config lists and custom fields are read by `functions/src/db/records/settings.ts` behind `GET /settings/...`: items of a system list by `config_item.list`, ordered by `order` then id, and each custom field with its `custom_field_option` rows in the same order. Archived flags, colour, icon, description, parent and `attrs` are left out of the record when empty.

Config item and custom field saves are in `functions/src/db/writes/settings.ts` behind the `/settings/...` routes (access `admin` `manage_config`). A `cf_<fieldId>` list key writes `custom_field_option`; any other key writes `config_item` with that `list`. Deleting a `custom_field` cascades its options and, through them, every answer. See [crm-data-reference.md](crm-data-reference.md#postgres-api-settings).

## Migrations, seed and checks

- `npm run db:generate` (in `functions/`) writes a migration into `functions/db/migrations/` from `schema.ts`; `npm run db:migrate` applies the pending ones to `DATABASE_URL` (from the root `.env`).
- `npm run db:seed` and the Maintenance reseed (`POST /dev/seed`, emulator and `npm run dev:local` only) both run `seedSample` in `functions/src/db/seed.ts`: in one transaction it empties every table, then inserts `src/data/` in dependency order and writes the `sample_data` row. It refuses a database that has staff but no `sample_data` row, so a real database is never emptied by mistake; `npm run db:seed -- --confirm-empty` overrides that.
- `npm run test:db` runs the tests in `functions/test/db/` on PGlite, an in-memory Postgres, with the migrations applied. `npm run db:check` times the hard queries on the real database.

## Where new data goes

- **A new fact about an existing thing:** a column on that table.
- **A list of ids on a record:** a join table named `<record>_<thing>` with a composite primary key, and an index on the second column if it is filtered by.
- **A new admin list:** a `list` value in `config_item`, unless it needs its own columns, then its own table (like `role`).
- **A new custom-field target:** a `<record>_field_answer` table made with `answerTable`.
- **Data that is only displayed as a whole:** `jsonb`. If a screen filters or sums it, make it columns.
- **A foreign key used in a `WHERE`:** an index in the same table definition.
- **A change of any kind:** edit `schema.ts`, run `npm run db:generate`, update `seed.ts` and the seed test, and update this file.

## Retired Firestore names

| Firestore                                                                                                          | Postgres                                                   |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `staff/{id}/history`                                                                                               | `staff_rate`                                               |
| `staff.leaveAllowances`, `leave`                                                                                   | `leave_allowance`, `leave_request`                         |
| `uid_to_staff`                                                                                                     | `staff.auth_uid`                                           |
| `quotes`, `quotes/versions`                                                                                        | `quote_group`, `quote_version`                             |
| `quoteTemplates`                                                                                                   | `quote_template`                                           |
| `projects/expenses`                                                                                                | `project_expense`                                          |
| `configurations/master/{teams, offices, regions, sectors, roles, permissions}`                                     | `team`, `office`, `region`, `sector`, `role`, `permission` |
| `configurations/master/{touchpointTypes, relationshipLevels, importanceLevels, playbookSections, tagGroups, tags}` | `config_item` (by `list`)                                  |
| `configurations/master/customFields`                                                                               | `custom_field`, `custom_field_option`                      |
| Derived fields (`unitIds`, `scopeIds`, `fieldValueKeys`, `hasOpenActions`, `influenced`, `approvedRevenue`)        | Queries                                                    |
| `backgroundJobs`, the Rebuild tool                                                                                 | Nothing                                                    |
