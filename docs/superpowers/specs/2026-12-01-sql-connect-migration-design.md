# Moving AgencyOS from Firestore to Firebase SQL Connect

Status: proposal for review, 2026-12-01. Nothing here is built yet.

Firebase Data Connect is now called **Firebase SQL Connect**. It is Postgres (Cloud SQL) behind a typed GraphQL layer, with generated client SDKs and Firebase Auth built in.

## Why

AgencyOS is relational and built around reports. Organisations contain people. Touchpoints link people, projects and staff. Actions hang off touchpoints. Utilisation joins staff, rates, allocations and timesheets. Profitability joins timesheets, rates and quote versions.

Firestore has no joins or `GROUP BY`, and allows one `array-contains` per query. To stay fast and cheap, the CRM had to copy data between records, keep the copies right with triggers, and repair them with background jobs and a Rebuild tool. Each later module would need the same.

In Postgres, each fact is stored once and every screen is a query.

## Goals

- Each fact is stored once. Records point at each other by id, with foreign keys enforcing it.
- No derived data to keep in step: no triggers, background jobs, Rebuild, reference sync or count checks.
- Firebase stays the platform: Auth, Hosting, Storage and the local emulator.
- Migrate before go-live, so no live data is at risk.
- Backups with point-in-time recovery from day one.

**Not goals:** a big visual redesign, or new features during the move.

## What goes away

| Today (Firestore)                                                                                                                                    | With SQL Connect                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Derived fields (`unitIds`, `scopeIds`, `fieldValueKeys`, `hasOpenActions`, `touchpointSubject`, last-touched dates, `influenced`, `approvedRevenue`) | Joins, a recursive query for the organisation tree, and `MAX`, `MIN` and `EXISTS` when read |
| `functions/` triggers, `backgroundJobs` and the Rebuild tool (≈1,500 lines and ≈1,700 lines of tests)                                                | Nothing                                                                                     |
| `crmInsights`, `queryTouchpoints` and `queryActions` callables                                                                                       | SQL Connect queries                                                                         |
| Reference sync, the persistent cache, `syncAt` and count checks                                                                                      | Plain queries, plus a short in-memory cache where it helps                                  |
| `answeredFieldIds`, `multiValuedFieldIds`, `open`, `completedOnTime`                                                                                 | Worked out in the query (`completedAt IS NULL`, `completedAt::date <= dueDate`)             |
| Firestore indexes (`firestore.indexes.json`)                                                                                                         | Postgres indexes in the schema                                                              |

The Vue stores and screens stay largely as they are. They call `IDataProvider` (`src/services/types.ts`, 88 methods), and a SQL Connect implementation replaces `firebase.service.ts` behind it.

## Schema outline

Tables are SQL Connect `@table` types. Ids stay as strings (`pp_riv_1`), so the seed data and links keep working. Lists of ids become join tables. Lists that are only ever shown, never queried, become JSON (`Any`).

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

These are what the spike must prove. Each one replaces a Function or a derived field today.

1. **An organisation's activity, sub-units included.** A recursive CTE finds the subtree. Touchpoints are then selected where `organisation` is in it, or where one of their people belongs to it, ordered by date and paged by a keyset cursor. Counts come from the same `WHERE`.
2. **Insights breakdown by custom field.** Join touchpoints in the period to their people's `PersonFieldAnswer` (falling back to the organisation's answer), then `GROUP BY` the option, with a "Not set" row.
3. **People sorted by last touched**, with "past contact window" and next step due. `LEFT JOIN LATERAL` gets each person's `MAX(touchpoint.date)` and `MIN(open action.dueDate)`, backed by `TouchpointPerson(person)` and `Touchpoint(date)` indexes.
4. **Staff utilisation over a date range.** Allocations and timesheets per staff member, against the `StaffRate` in effect for each day.

Queries 1 to 3 need `WITH RECURSIVE` and `LATERAL`, which may need **native SQL** (`_select`). Native SQL is in **Preview**: no SLA, and it may change. The spike checks whether the typed GraphQL operations cover any of these. Where they don't, it keeps the native SQL small, in one file, and covered by tests, so a breaking change is cheap to fix.

## Access control

Today's Firestore rules let any signed-in user read and write everything. The callables check the staff member's CRM permission.

The plan:

- Every operation uses `@auth(level: USER)`.
- Each operation checks that the caller is a staff member (`Staff.authUid = auth.uid`) and, where the callables check today, that the permission set grants the module. In SQL Connect this is an `@check` on a lookup, or a join inside native SQL.
- The spike confirms which of those two patterns is cleanest, and that a non-staff account is refused.

## The emulator and seeing your data

- `firebase emulators:start` runs a SQL Connect emulator backed by **PGlite**, Postgres compiled to run in Node. It behaves like Cloud SQL, but its Postgres version may differ.
- **The Emulator UI has no table browser for SQL Connect.** To look at data you have two options:
  - **The SQL Connect VS Code extension.** Run any query or mutation against the emulator and see the JSON result. It can also generate them from the schema.
  - **A real local Postgres.** Point the emulator at one with the `FIREBASE_DATACONNECT_POSTGRESQL_STRING` setting, then browse the tables in a desktop tool such as TablePlus, DBeaver or pgAdmin, with normal spreadsheet-style views and SQL. This comes from a 2024 maintainer answer, so the spike confirms it still works.
- **In production:** the Firebase console has a SQL Connect page for running queries, and Cloud SQL Studio browses tables.

The spike will settle which local setup to use. My expectation is a local Postgres plus TablePlus or DBeaver, because it gives the visual table browsing you have today.

## Cost

- **Cloud SQL instance.** The default shared-core instance (1 vCPU, ~0.6 GB, 10 GB) starts at about $9–$10 a month. A small dedicated instance is more like $25–$50 a month. On the Blaze plan, the default instance is free for the first 3 months.
- **SQL Connect operations.** The first 250,000 client operations a month are free, then $0.90 per million. 60 users is well inside the free amount.
- **Backups.** Automated backups and point-in-time recovery cost a little extra storage.

Expected total: about $10–$30 a month, flat, with no per-read costs.

## Effort

One "session" here is one focused working block of the size of the CRM phases we've just done.

| Step                                                                                                                                           | Sessions  | Notes                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------- |
| 1. Spike: SQL Connect and the emulator, the CRM schema, the 4 hard queries, the access check, the generated SDK called from Vue                | 1–2       | Go or no-go point. Decides typed GraphQL against native SQL, and the local data browser. |
| 2. Full schema and seed: every table, indexes, and the sample data loaded through mutations                                                    | 1–2       |                                                                                          |
| 3. CRM data layer: people, organisations, touchpoints, actions, Insights and custom fields on SQL Connect; delete the Functions, jobs and sync | 3–4       | The biggest step. Most of the code removed comes out here.                               |
| 4. Projects, quotes, expenses, allocations and timesheets                                                                                      | 2         |                                                                                          |
| 5. Staff, leave, rates, hardware, settings, permissions, sign-in mapping and Storage links                                                     | 2         |                                                                                          |
| 6. Tests, docs, Cloud SQL set-up, backups and point-in-time recovery, a test restore, deploy                                                   | 1–2       |                                                                                          |
| **Total**                                                                                                                                      | **10–14** | The code shrinks overall: the Functions and sync layers go.                              |

## Risks

| Risk                                                                                               | Mitigation                                                                                                  |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Native SQL is in Preview                                                                           | Keep it to the few queries that need it, in one place, covered by tests. Prefer typed operations elsewhere. |
| PGlite differs from Cloud SQL Postgres                                                             | Run the hard-query tests against a real local Postgres too.                                                 |
| Live updates go: the reminders listener, the job progress and the reference syncs use `onSnapshot` | Re-query on focus and after saves. Reminders refresh on a timer. Job progress goes with the jobs.           |
| The offline cache goes                                                                             | Not needed for an office tool. Pages load from the server on each visit.                                    |
| SQL Connect is a younger product than Firestore                                                    | The spike is the go or no-go. The fallback is Cloud SQL with a small API, using the same schema and SQL.    |

## The spike, concretely

**Done when:**

- `dataconnect/` holds the CRM tables from this outline, and the emulator starts with `npm run dev`.
- The sample CRM data loads.
- Hard queries 1–4 return the same figures as today's app on the sample data, each with a test.
- A Vue page calls the generated SDK. A non-staff account is refused.
- Local table browsing works one way or the other, and the other is ruled out.
- A written go or no-go, with the native SQL count and any surprises.

**It needs:**

- the Firebase CLI's SQL Connect emulator, which the CLI downloads on first start
- the SQL Connect VS Code extension (optional)
- a local Postgres, if we try the table-browser route

The spike lives on a branch and doesn't touch the Firestore code.
