# Moving AgencyOS from Firestore to Postgres

Status: Plan 2 done (2026-12-03). Every module runs on Postgres behind the `api` Function and Firestore is removed. Automated checks: `test:db` 277 tests in 18 files and root `vitest` 392 tests in 44 files pass (after the final-review fixes); `db:migrate` applies cleanly; `db:check` runs all 12 queries (warm 26 to 111 ms); `vite build` passes; `lint:types` shows only the 8 known `ProjectDetailView.vue` errors. Browser walkthrough (Auth, Functions and Storage emulators, no Firestore): every module passes as Ron Swanson (admin); as `st_11` (projects only) Admin and CRM are refused, leave approval is not offered, and Projects loads without errors after the organisation-read fix. Resourcing and Dashboard are still placeholder pages, so allocations were exercised through the browser API module.

- **Speed:** warm list, activity and Insights queries take 27 to 80 ms on the Supabase dev database (`npm run db:check`). The first query after the database was idle took 151 ms, over the 100 ms target.
- **Root lint and build are red** because of errors that were already there, in files the CRM work did not touch: 14 ESLint errors (6 in `ProjectDetailView.vue`), 6 prettier failures, and `vue-tsc` stops on the 8 known `ProjectDetailView.vue` errors. `vite build` passes.
- **Deploy blockers:** none open. `functions/.env.example` holds a placeholder `DATABASE_URL`, and local history was rewritten so no commit holds the real one; it was never pushed. Plan 2 closed the Admin and Projects split. The API checks whose leave and hardware records a caller may change. Sign-in without a verified email and unnarrowed leave lists are accepted for now; see `docs/api-reference.md` Known gaps.

AgencyOS moves its data from Firestore to **Postgres**. The browser never talks to the database. It calls a **Firebase Functions API**, and only the API reads and writes Postgres.

- **During development**, the database is a hosted **Supabase** project, for its browser table editor.
- **For go-live**, it is **Cloud SQL for PostgreSQL** in the same Google Cloud project as everything else.
- **For now (decided 2026-12-04)**, production is a second, separate **Supabase** project, changed only through migrations, and the web app moves from Netlify to Firebase Hosting. Cloud SQL stays the later target.
- **People running the open-source version** can use any Postgres.

Changing database means changing one connection string.

```text
Vue app ──(Firebase Auth ID token)──> Functions API ──(SQL, pooled)──> Postgres
                                                                         │
                                  development: hosted Supabase (Studio table editor)
                                  production: Cloud SQL, in the Firebase project
                                  tests: PGlite (Postgres running inside Node)
```

## Why

AgencyOS is relational and built around reports. Organisations contain people. Touchpoints link people, projects and staff. Actions hang off touchpoints. Utilisation joins staff, rates, allocations and timesheets. Profitability joins timesheets, rates and quote versions.

Firestore has no joins or `GROUP BY`, and allows one `array-contains` per query. To stay fast and cheap, the CRM had to copy data between records, keep the copies right with triggers, and repair them with background jobs and a Rebuild tool. Each later module would need the same.

In Postgres, each fact is stored once and every screen is a query.

## Goals

- Each fact is stored once. Records point at each other by id, with foreign keys enforcing it.
- No derived data to keep in step: no triggers, background jobs, Rebuild, reference sync or count checks.
- Firebase and Google Cloud stay the platform: Auth, Functions, Hosting, Storage and Cloud SQL, in one project.
- The database is swappable: plain Postgres, no vendor-specific features.
- Every read and write goes through the API, which checks who is asking.
- Migrate before go-live, so no live data is at risk.
- Backups with point-in-time recovery from day one.

**Not goals:** a big visual redesign, or new features during the move.

## What goes away

| Today (Firestore)                                                                                                                                    | With Postgres                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Derived fields (`unitIds`, `scopeIds`, `fieldValueKeys`, `hasOpenActions`, `touchpointSubject`, last-touched dates, `influenced`, `approvedRevenue`) | Joins, a recursive query for the organisation tree, and `MAX`, `MIN` and `EXISTS` when read |
| `functions/` triggers, `backgroundJobs` and the Rebuild tool (≈1,500 lines and ≈1,700 lines of tests)                                                | Nothing                                                                                     |
| `crmInsights`, `queryTouchpoints` and `queryActions` callables                                                                                       | API endpoints running SQL                                                                   |
| Reference sync, the persistent cache, `syncAt` and count checks                                                                                      | Plain queries, plus a short in-memory cache where it helps                                  |
| `answeredFieldIds`, `multiValuedFieldIds`, `open`, `completedOnTime`                                                                                 | Worked out in the query (`completedAt IS NULL`, `completedAt::date <= dueDate`)             |
| Firestore indexes (`firestore.indexes.json`)                                                                                                         | Postgres indexes in the schema                                                              |

The Vue stores and screens stay largely as they are. They call `IDataProvider` (`src/services/types.ts`, 88 methods), and an implementation that calls the Functions API replaces `firebase.service.ts` behind it. The API's endpoints follow the same method list, so stores and screens change little.

## Schema outline

Tables are defined in TypeScript with **Drizzle ORM** (`functions/src/db/schema.ts`). Drizzle Kit generates the versioned SQL migrations from them. Ids stay as strings (`pp_riv_1`), so the seed data and links keep working. Lists of ids become join tables. Lists that are only ever shown, never queried, become `jsonb` (written `Any` below). Lists of plain values become arrays (`[String]` is `text[]`).

### CRM

| Table                   | Columns (key ones)                                                                                                                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Organisation`          | `id`, `name`, `parent → Organisation`, `relationship` (`external`, `internal`), `status`, `sector → Sector`, `region → Region`, contact details, `relationshipLevel`, `importanceLevel`, `links: Any`, `archived`, `createdAt`, `updatedAt` |
| `OrganisationOwner`     | `organisation`, `staff`                                                                                                                                                                                                                     |
| `Person`                | `id`, `fullName`, `organisation → Organisation`, `jobTitle`, contact details, `isMainContact`, `owner → Staff`, `region`, `cadence`, `relationshipLevel`, `importanceLevel`, `playbook: Any`, `links: Any`, `archived`, audit fields        |
| `PersonSupportingOwner` | `person`, `staff`                                                                                                                                                                                                                           |
| `PersonSector`          | `person`, `sector`                                                                                                                                                                                                                          |
| `PersonConnection`      | `person`, `other → Person`, `type`, `note`                                                                                                                                                                                                  |
| `Touchpoint`            | `id`, `date`, `type → ConfigItem`, `subject`, `notes`, `organisation → Organisation`, `externalAttendeeNames: [String]`, `links: Any`, `alertAcknowledged`, audit fields                                                                    |
| `TouchpointPerson`      | `touchpoint`, `person`                                                                                                                                                                                                                      |
| `TouchpointStaff`       | `touchpoint`, `staff` (internal attendees)                                                                                                                                                                                                  |
| `TouchpointProject`     | `touchpoint`, `project`, `shown`                                                                                                                                                                                                            |
| `Action`                | `id`, `text`, `dueDate`, `owner → Staff`, `completedAt`, `touchpoint → Touchpoint` (optional), `organisation → Organisation`, audit fields                                                                                                  |
| `ActionPerson`          | `action`, `person`                                                                                                                                                                                                                          |
| `Tag`, `TagGroup`       | Admin lists, linked through `OrganisationTag`, `PersonTag`, `TouchpointTag` and `ProjectTag`                                                                                                                                                |
| `CustomField`           | `id`, `name`, `kind`, `appliesTo: [String]`, `filterable`, `showOnCards`, `reportable`, `inheritInTree`, `order`, `archived`                                                                                                                |
| `CustomFieldOption`     | `id`, `field → CustomField`, `name`, `order`, `color`, `icon`, `description`, `archived`                                                                                                                                                    |
| `FieldAnswer` tables    | `PersonFieldAnswer`, `OrganisationFieldAnswer`, `ProjectFieldAnswer` and `TouchpointFieldAnswer`, each with (`record`, `option → CustomFieldOption`). One row per answer, so Insights can `GROUP BY` the option.                            |

### Projects and quotes

| Table            | Columns (key ones)                                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Project`        | `id`, `name`, `organisation`, `status`, dates, `estimatedBudgetValue`, `defaultUpliftMultiplier`, closure fields, `involvedAt`, `strategicValue`, `leadStaff → Staff`   |
| `ProjectPerson`  | `project`, `person`                                                                                                                                                     |
| `QuoteGroup`     | `id`, `project`                                                                                                                                                         |
| `QuoteVersion`   | `id`, `group → QuoteGroup`, `version`, `status`, `description`, `dateCreated`, `content: Any` (sections, items, percentage items, expenses and config, as one snapshot) |
| `QuoteTemplate`  | `id`, `name`, `description`, `content: Any`, `defaultContingencyPercent`                                                                                                |
| `ProjectExpense` | `id`, `project`, `description`, `amount`, `date`, `category`                                                                                                            |
| `Allocation`     | `id`, `project`, `staff`, `hours`, `startDate`, `endDate`, `status`, `billableType`, `notes`                                                                            |
| `Timesheet`      | `id`, `project`, `staff`, `date`, `hoursLogged`                                                                                                                         |

A project's "influenced" flag and approved revenue become queries. Influenced means it has a touchpoint with one of its people on or before `involvedAt`. Approved revenue is the approved quote version's total.

### Team, settings and assets

| Table                                                      | Columns (key ones)                                                                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Staff`                                                    | `id`, `fullName`, `email` (unique), `authUid` (unique), `jobTitle`, `team`, `office`, `lineManager → Staff`, `workingDays: [Int]`, dates, `archived`                                |
| `StaffPermission`                                          | `staff`, `permission`                                                                                                                                                               |
| `StaffRate`                                                | (was `staff/history`) `staff`, `effectiveDate`, `hourlyRate`, `weeklyCapacity`, `targetUtilization`                                                                                 |
| `LeaveRequest`, `LeaveAllowance`                           | `staff`, then the current fields                                                                                                                                                    |
| `Team`, `Office`, `Region`, `Sector`, `Role`, `Permission` | As now. `Permission.access: Any`.                                                                                                                                                   |
| `ConfigItem`                                               | `id`, `list` (`touchpointTypes`, `relationshipLevels`, `importanceLevels`, `playbookSections`), `name`, `order`, `color`, `icon`, `description`, `parent`, `attrs: Any`, `archived` |
| `Hardware`                                                 | `id`, `name`, `type`, `serialNumber`, `condition`, `office`, `assignedTo → Staff`, `purchaseDate`, `archived`                                                                       |

`uid_to_staff` is replaced by `Staff.authUid`.

## The hard queries

These are what the spike must prove. Each one replaces a Function or a derived field today, and each is plain Postgres SQL.

1. **An organisation's activity, sub-units included.** A recursive CTE finds the subtree. Touchpoints are then selected where `organisation` is in it, or where one of their people belongs to it, ordered by date and paged by a keyset cursor. Counts come from the same `WHERE`.
2. **Insights breakdown by custom field.** Join touchpoints in the period to their people's `PersonFieldAnswer` (falling back to the organisation's answer), then `GROUP BY` the option, with a "Not set" row.
3. **People sorted by last touched**, with "past contact window" and next step due. `LEFT JOIN LATERAL` gets each person's `MAX(touchpoint.date)` and `MIN(open action.dueDate)`, backed by `TouchpointPerson(person)` and `Touchpoint(date)` indexes.
4. **Staff utilisation over a date range.** Allocations and timesheets per staff member, against the `StaffRate` in effect for each day.

Drizzle's query builder covers most queries. Recursive CTEs and `LATERAL` joins use its `sql` template, which stays parameterised.

## The API

- **One HTTPS Function, `api`**, with routes grouped by module (`/crm/people`, `/crm/touchpoints`, `/projects/...`). One deployed Function means one cold start to keep warm, not dozens.
- **Thin handlers.** Each route checks access, validates its input with a Zod schema, runs one query module and returns JSON. The SQL lives in `functions/src/db/queries/<module>.ts`.
- **Transactions** wrap any save that writes several tables, such as a touchpoint with its people, actions and answers.
- **Connections:** a small pool per Function instance. Supabase's pooler during development. The Cloud SQL Node connector in production.
- **Cold starts:** `minInstances: 1` in production, a few dollars a month, so the first request of the day isn't slow.

## Access control

Today's Firestore rules let any signed-in user read and write everything. Only the callables check the staff member's CRM permission.

With the API:

- Every request carries the Firebase Auth ID token. The API verifies it with the Admin SDK and finds the staff member by `Staff.authUid`, falling back to their email on first sign-in.
- Each route declares the module and action it needs (for example `crm.edit_organisation`). One middleware checks it against the staff member's permission sets.
- The database is never reachable from the browser. Only the API connects, and Supabase's public API keys are never used.

This is stricter than today: nothing reaches the data without a permission check.

## Seeing your data

- **Development:** the Supabase dashboard's Table Editor shows every table as a spreadsheet, with filters, inline edits and an SQL editor. The test data lives in your Supabase project, so you can view it from any machine.
- **Tests:** PGlite, in memory. There's nothing to install and nothing to clean up.
- **Production:** Cloud SQL Studio in the Google Cloud console browses tables and runs SQL. TablePlus or DBeaver can connect through the Cloud SQL Auth Proxy.
- **Offline local development** (optional, later): Docker Desktop with the Supabase CLI, or the PostgreSQL Windows installer.

## Environments

| Where           | Database                                 | Set by                                   |
| --------------- | ---------------------------------------- | ---------------------------------------- |
| Your machine    | Hosted Supabase project (session pooler) | `DATABASE_URL` in `functions/.env.local` |
| Automated tests | PGlite in memory                         | The test setup                           |
| Production      | Cloud SQL for PostgreSQL                 | A Functions secret (Secret Manager)      |

The Auth, Functions and Storage emulators keep running locally. Only the database is remote during development.

## Cost

- **Development:** Supabase free tier, $0. Free projects pause after a week without use and resume on request.
- **Production:** a Cloud SQL shared-core instance starts at about $9–$10 a month. A small dedicated instance is about $25–$50 a month. Automated backups and point-in-time recovery add a little storage cost. Keeping one Functions instance warm adds a few dollars.
- **No per-read charges.**

Expected production total: about $15–$40 a month, flat.

## Effort

One "session" is one focused working block of the size of the CRM phases.

| Step                                                                                                                                                             | Sessions  | Notes                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------- |
| 1. Spike: the CRM schema in Drizzle, migrations to Supabase, the 4 hard queries with tests, the API with the token and permission check, one Vue page calling it | 1–2       | Go or no-go point.                                                   |
| 2. Full schema, migrations and seed script for every module                                                                                                      | 1–2       |                                                                      |
| 3. CRM API and data layer; delete the Firestore triggers, jobs, sync and callables                                                                               | 3–4       | The biggest step. Most of the code removed comes out here.           |
| 4. Projects, quotes, expenses, allocations and timesheets                                                                                                        | 2         |                                                                      |
| 5. Staff, leave, rates, hardware, settings, permissions, sign-in mapping and Storage links                                                                       | 2         |                                                                      |
| 6. Tests, docs, Cloud SQL set-up, secrets, backups and point-in-time recovery, a test restore, deploy                                                            | 2         |                                                                      |
| **Total**                                                                                                                                                        | **11–14** | Overall the code shrinks: the Firestore triggers and sync layers go. |

## Risks

| Risk                                                                         | Mitigation                                                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Cold starts make the first request slow                                      | `minInstances: 1` in production. One `api` Function, not many.                                    |
| Too many database connections from Function instances                        | A small pool per instance, the provider's pooler, and a cap on Function concurrency.              |
| PGlite in tests differs from Supabase and Cloud SQL                          | Also run the query tests against the Supabase project before calling each migration step done.    |
| Live updates go: the reminders listener and job progress use `onSnapshot`    | Re-query on focus and after saves. Reminders refresh on a timer. Job progress goes with the jobs. |
| The offline cache goes                                                       | Not needed for an office tool.                                                                    |
| Latency between the local emulators and a remote database during development | Create the Supabase project in London (`eu-west-2`).                                              |

## The spike, concretely

**Done when:**

- `functions/src/db/` holds the CRM tables from this outline as a Drizzle schema, with a generated migration applied to the Supabase project.
- A seed script loads the sample CRM data, and you can see it in the Supabase Table Editor.
- Hard queries 1–4 return the same figures as today's app on the sample data, each with a test on PGlite.
- The `api` Function verifies the token and the permission, and the People page reads through it. A non-staff account is refused.
- A written go or no-go, with any surprises.

**It needs:**

- **From you:** a Supabase account and a project in London, with its connection string in `functions/.env.local`.
- **npm packages in `functions/`:** `drizzle-orm` and `pg` (runtime), `zod` (input checks), and `drizzle-kit` and `@electric-sql/pglite` (development only).

The spike lives on the `spike/postgres` branch and doesn't touch the Firestore code.

## Spike results (2026-12-01)

**Verdict: go.** Every "done when" item passed on the `spike/postgres` branch.

| Check                 | Result                                                                                                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema and migrations | 32 tables in `functions/src/db/schema.ts`. Drizzle Kit generated two migrations and applied them to the Supabase project (Postgres 17.12).                                                                                      |
| Sample data           | `npm run db:seed` (in `functions/`) loads it, every reference checked by a foreign key. It's visible in the Supabase Table Editor.                                                                                              |
| Hard queries 1–4      | Each matches today's app logic on the sample data: 18 PGlite tests. Each also failed when its query was broken on purpose. `npm run db:check` runs them on Supabase in 30–40 ms each, once connected.                           |
| Access                | The `api` Function verifies the Firebase token and applies the app's own `canAccess` rule. It refuses requests with no sign-in, a bad token, a non-staff account, or staff without CRM access, and rejects bad input (9 tests). |
| The app               | `/spike/postgres` signs in, calls the API and lists people by last touched, from Supabase through the Functions emulator. The first call took 664 ms, including opening the connection.                                         |

**What it found:**

- **Foreign keys caught data quirks Firestore hid.** Some references and dates are stored as `''` for "none" (sector, region, a project's dates, an internal allocation's project), and the seed turns these into `null`. The real API should only accept `null`.
- **Three schema corrections:**
  - an allocation's project is optional, for internal bookings
  - a touchpoint's project link records both "discussed" and "shown"
  - staff need working days and employment dates for capacity
- **`pg` must stay outside the Functions bundle.** It's CommonJS that requires Node built-ins. `build.mjs` now marks it external, like the Firebase SDKs.
- **Cold start:** the bundle takes about 4 seconds to load warm, and 16 seconds the first time on Windows. The emulator gives up after 10 seconds when reading the Functions. Production needs `minInstances: 1`, and the bundle should stay lean.
- **Revoked sessions:** the Admin SDK compares the original sign-in time with the account's "valid since" time, so a revoked session can't be fixed by refreshing the token. The app now retries once with a fresh token. Beyond that, the person signs in again.

**Not covered yet:**

- **Writes:** saving a touchpoint with its people, actions and answers in one transaction.
- **Cloud SQL itself:** the connector and its certificate. The spike trusts Supabase's certificate without checking it.
- **A deployed cold start.**
- **Performance at full size.** The sample has 26 people. A separate scale test was dropped (2026-12-02): 10,000 people is small for Postgres, and the API logs every request's time. Instead, each list or lookup query gets a test proving Postgres can answer it from an index (plan 1, Task 3's `expectIndexScan`).

**Running it:**

- **Load the sample data:** from `functions/`, run `npm run db:migrate`, then `npm run db:seed`.
- **Run the query and API tests:** `npm run test:db`.
- **Time the queries on the real database:** `npm run db:check`.
