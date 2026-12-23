# Architecture

Last reviewed: 2026-12-23

How AgencyOS is built, how a request flows, every API route and the access it needs, how the app loads and caches data, and how it is deployed. What it does is in the [PRD](PRD.md); every table is in [Database](DATABASE.md).

Update this file in the same commit as any change to a route, its body or access, a store or cache, the Function's configuration, an environment or the deploy workflow.

## 1. Goals

1. **Configurable, not forked.** One codebase runs for any agency; company-specific values are data in Admin.
2. **Secure by construction.** The browser is untrusted; one API decides every read and write.
3. **Built for thousands of records.** Paged reads, counts in SQL, derived values computed on read.
4. **Maintainable by a small team.** Few moving parts, conventional tools, one way to do each thing.
5. **Open-source ready.** No secrets or company names in source; any Postgres and any Firebase project work.

## 2. Tech stack

| Layer        | Technology                                                                                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web app      | Vue 3 (`<script setup>`), TypeScript strict, Vite, Vue Router (lazy routes), Pinia setup stores, Tailwind CSS 4, Lucide icons, Chart.js (`vue-chartjs`)                      |
| Auth         | Firebase Auth: Google and email/password. Public sign-up is off on deployed projects.                                                                                        |
| API          | One HTTPS Cloud Function (2nd gen, `nodejs24`), `api`, in the `crm` Functions codebase (`functions/`). Zod for input, Drizzle ORM for SQL. Bundled by `functions/build.mjs`. |
| Database     | PostgreSQL on Supabase; PGlite in tests and `npm run dev:local`. See [Database](DATABASE.md).                                                                                |
| File storage | Firebase Storage (staff photos under `profile_pictures/`), rules in `storage.rules`.                                                                                         |
| Hosting      | Firebase Hosting (SPA rewrite to `index.html`; `/assets/**` cached for a year, immutable). CSP added at build by `@greener-games/vite-csp`.                                  |
| CI/CD        | GitHub Actions: `checks.yml`, `deploy.yml` → `deploy-environment.yml`. Conventional commits (commitlint), Husky + lint-staged on commit.                                     |
| Node         | Node 24 for development and CI (`engines`: Node ≥ 22.13). Java 21+ for the Firebase emulators.                                                                               |

## 3. System context

```mermaid
flowchart LR
  user([Staff member]) --> web[Vue SPA<br/>Firebase Hosting]
  web -- sign-in --> auth[Firebase Auth]
  web -- "HTTPS + Bearer ID token" --> api[api Function]
  web -- staff photos --> storage[Firebase Storage]
  api -- verifyIdToken --> auth
  api -- Drizzle / SQL --> pg[(Postgres · Supabase)]
  ci[GitHub Actions] -- migrate --> pg
  ci -- deploy --> web & api & storage
```

- **The browser is untrusted.** Router guards and hidden buttons are for experience only; the API decides.
- **The API is the only way to the data.** It verifies the caller, loads their staff record and permissions, validates input, then runs the query.
- **The browser and API share code** through the `@/` alias: types, `canAccess` (`src/utils/permissions.ts`), leave rules and derivation helpers, so the two sides cannot drift.

## 4. Repository structure

```
src/                          Web app
  main.ts, App.vue            Bootstrap: Pinia, router, toast container
  router/index.ts             Lazy routes with meta.permission, navKey, title; beforeEach guard
  views/                      Route-level pages (crm/ holds the CRM pages)
  components/
    shared/ui/                Design-system primitives (see DESIGN_SYSTEM.md)
    shared/layout/            AppShell, AppPageLayout, AppSidebar
    shared/tags/              Tag picker, chips, icons, alerts
    crm/ projects/ quotes/ admin/ leave/ hardware/   Feature components by module
  composables/                Stateful logic per screen or feature (use*.ts)
  stores/                     Pinia setup stores, one per domain (*.store.ts)
  services/                   API clients: api.service.ts (transport), apiData.service.ts (dataService),
                              crm*.service.ts, api/*.api.ts per module
  utils/                      Pure logic, no Vue or I/O; most unit tests live here
  config/, constants/, types/ Default lists, icon keys, shared types
  data/                       Fictional sample data used by the seed
  lib/firebase.ts             Firebase app, Auth, Storage, emulator wiring, API base URL
  guards/                     Architecture guard tests (no whole activity reads)
functions/                    The `crm` Functions codebase
  src/index.ts                Exports `api` (onRequest, region from config.ts, cors: true)
  src/api/index.ts            handleApiRequest: route → authorise → validate → run → JSON
  src/api/access.ts           authorise, callerCan, ApiError, PROJECT_READ
  src/api/router.ts           Route type, defineRoutes
  src/api/routes/*.ts         Routes per module
  src/api/schemas/*.ts        Zod bodies and queries
  src/api/peopleOpsRules.ts   Leave and hardware row rules
  src/auth/                   Staff sign-in creation, debug users
  src/db/schema.ts            Drizzle schema (source of migrations)
  src/db/records|queries|writes/   Loaders, read queries, transactional writes
  src/db/seed.ts, checkCli.ts      Sample data seed; query timing
  src/local/                  Local API over PGlite (npm run dev:local)
  db/migrations/              Generated SQL and snapshots
  test/db/                    Database and API tests (PGlite)
scripts/                      emulators.mjs, local-api.mjs, health-check.js
.github/workflows/            checks.yml, deploy.yml, deploy-environment.yml, deploy-instance.yml
```

**Dependency rules.** Views → composables → stores → services → `api.service.ts`. A util imports nothing from Vue or services. Shared UI never imports feature code. A component script over ~50 lines moves logic into a composable or util. Stores hold shared state; screen-specific data lives in the composable that loads it.

## 5. Front-end data flow

### Transport

All calls go through `src/services/api.service.ts`: it adds `Authorization: Bearer <ID token>`, retries once with a fresh token when the API answers 401, supports a per-call `timeoutMs`, and turns failures into `ApiRequestError` (`status`, the API's message, `fromApi`; status `0` means no reply). `dataService` (`ApiDataProvider` in `apiData.service.ts`) is the app-facing interface over it.

### Sessions and sign-out

- `auth.store.ts` listens to Firebase Auth, loads `GET /me` (staff record, permission sets, leave allowances, global feature overrides into `features.store.ts`) and refuses sign-ins with no staff record or an archived one, with a visible message.
- Every signed-in staff member always holds `my_data` `view` (`src/utils/permissions.ts`), and sign-in lands on `my-data` unless `?redirect=` points to a route the caller can access under both permissions and workspace feature settings (`src/utils/landingRoute.ts`).
- `logout()` runs the `onBeforeSignOut` hooks (a throwing hook is logged; the rest still run), signs out, resets state and reloads the page, so no signed-in state survives. A tab that had a signed-in member and sees a sign-out from another tab also reloads.

### CRM reference data (`crm.store.ts`)

- `organisations`, `people` and `projects` are loaded whole once per session (`ensureLoaded()`, shared promise; `isLoaded` true once all three plus the config lists have loaded) and re-read with `reload(kind?)`. Nothing polls: another user's changes show after a reload.
- A failed load logs `[crm] loading reference records failed`, shows the toast "Unable to load CRM data." and lets the next `ensureLoaded()` retry.
- Detail pages fetch their own record (`useReferenceRecord`) so they show before the store loads; once loaded, only the store counts, so a deleted record doesn't stay on screen.
- **Edits wait for the store:** `canEdit`, `canLog`, `canCreateProject` need `isLoaded` and the record held, or a save would take the create path and overwrite `createdAt`/`createdBy`.
- Arrays are `shallowRef`s replaced on every write, never mutated. After a save the store upserts the record the server returned. Project saves made outside the CRM (create, edit, status, closure, budget, quote approval) pass the returned project to `cacheProject`, so Insights and the CRM pages reflect them without a reload. Derived state: `orgIndex` (`buildOrgIndex`), `personLookup`, `projectLookup`.
- Config lists and custom fields are loaded whole by `configLists.store.ts` once per session until `refresh()`.

### CRM activity (touchpoints and actions)

Never loaded whole. `crmActivity.store.ts` wraps `crmActivity.service.ts` (the `/crm/activity` routes) and the list routes with session caches made by `createActivityCache` (`src/utils/activityCache.ts`):

| Cache                                                      | Key                                                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Timeline pages                                             | `timeline:<kind>:<id>:<subUnits>:<pageSize>:<pageIndex>`                                                                        |
| Counts                                                     | `count:<kind>:<id>:<subUnits>:…`, `overdue:unit:<id>:<subUnits>:<today>`, `own:<staffId>:open`, `own:<staffId>:overdue:<today>` |
| Touchpoints, actions, actions per touchpoint               | By id                                                                                                                           |
| Touchpoints and Actions list pages                         | The whole request, cursor included                                                                                              |
| Insights results and overdue reads (`useInsightsActivity`) | The whole request, versioned by the store's `revision`                                                                          |

- Entries expire after five minutes (`ACTIVITY_CACHE_TTL_MS`); a page reload empties them.
- After each local write, `noteWriteSet` replaces or deletes cached records, drops pages and counts for every person and unit touched, drops `own:` counts and list pages, and bumps `revision`; readers reload from page one. The store then re-reads the affected people (`GET /crm/people?ids=`, ≤ 500 per request) so last-touched and next-step dates update without a reload.
- Reminders (`useCrmReminders`) poll `GET /crm/activity/mine/overdue` now, every five minutes and on focus/visibility, restart when the date changes, and stop on unmount and sign-out.

| Composable                                                                     | Reads                                                                                                |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `usePersonList`, `usePersonDetail`                                             | `people`, `personLookup`, `orgIndex`, `isLoaded`                                                     |
| `useOrganisationDetail`, `useCrmRollupData`                                    | `orgIndex`, `people`, `projects`, `isLoaded`; counts from `useUnitActivityCounts`                    |
| `useTimeline` (`TouchpointTimeline`)                                           | One cursor page at a time with `timelineTotal`; sub-units toggle sends `includeSubUnits`             |
| `useTouchpointList`, `useActionList` (`useListPages`)                          | List routes, one cursor page at a time; filter changes debounce 250 ms; filters in the URL, page not |
| `useTouchpointForm`, `useActionForm`, `useTouchpointView`, `useActivityRecord` | `touchpoint(id)`, `action(id)`, `actionsFor([id])`; an edit can't save until loaded                  |
| `useCrmInsights` (`useInsightsActivity`)                                       | `POST /crm/insights/activity`, overdue list (≤ 100 shown), plus reference arrays                     |
| `useCustomFieldAdmin`                                                          | In-memory answer counts plus `countFieldUsage`; a failed count blocks deletion                       |
| `useCrmSearch`                                                                 | `people`, `projects`, `orgIndex`                                                                     |

### CRM writes

Three layers: **store** (`saveOrganisation`, `savePerson`, `saveTouchpoint`, `deleteTouchpoint`, `saveAction`, `setActionDone`, `deleteAction`; failures show a toast and return `{ ok: false }`) → **service** (`crm.service.ts`: reads what the planners need through the activity store) → **planners** (`src/utils/crmWrites.ts`: `planTouchpointSave`, `planTouchpointDelete`, `planActionSave`, `planActionDelete`, each returning a `CrmWriteSet`) → `POST /crm/write-sets`, written in one transaction ([Database §8](DATABASE.md#8-how-data-is-written)).

### Other modules

Projects, quotes, staff, leave, hardware, allocations and admin use `src/services/api/*.api.ts` and their composables (`useProjects`, `useLeave`, `useHardware`, `useAdminData`…), loading the lists they show and re-reading after a save.

## 6. API standards

### Request lifecycle (`handleApiRequest`)

1. Strip trailing slashes; find the route by method and pattern (404 `Not found.` if none).
2. `authorise()` with the route's `access`.
3. Parse the body with the route's Zod schema; queries are parsed inside the handler.
4. Run the handler with `{ db, caller, params, query, body }`.
5. Answer 200 JSON, or 204 when the handler returns nothing. Log method, path and duration.

### Authentication and authorisation

- Every request carries `Authorization: Bearer <Firebase ID token>`, verified with the Admin SDK.
- The caller's `staff` row is found by `auth_uid`; by case-insensitive email only while the row has no `auth_uid` (the first sign-in then sets it). An email match on a row bound to another sign-in is a 403, as is an archived staff member on every route.
- Email verification is not required (admin-provisioned accounts are unverified). That is safe only while public sign-up is off on the Firebase project ([§8](#8-environments-and-deployment)).
- A route's `access` is a list of `[page, action]` pairs (any one passes `canAccess`) or `'staff'` (any signed-in staff member). An admin passes every pair. Rules that depend on the record use `callerCan()` in the handler.
- `mine` routes and filters use the caller's own staff id, never one from the request.

### Conventions

| Topic        | Rule                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Paths        | Lower-case nouns, ids as `[\w-]+` path segments. Specific paths (`/staff/rates`, `/settings/.../order`) are registered before `/:id` ones. |
| Bodies       | JSON wrapped in the record name (`{ organisation }`, `{ item }`). Unknown keys stripped. A body id that differs from the path id is a 400. |
| Answers      | Wrapped in a name (`{ people: [...] }`, `{ project }`). 204 with no body when there is nothing to say.                                     |
| Lists        | Small reference lists return whole. Activity lists use keyset cursors (`nextCursor`) with an exact `total`; `pageSize` 1–200.              |
| Id lists     | `[\w-]+`, at most 500 per request (10,000 `personIds` for Insights).                                                                       |
| Dates        | `YYYY-MM-DD` for days, ISO 8601 with offset for moments. "Today" is sent by the browser so overdue matches the user's day.                 |
| Deletes      | Archive (`archived = true`), except leave requests, allocations and project expenses, which remove the row.                                |
| Transactions | Any write touching several tables runs in one transaction.                                                                                 |

### Errors

Errors are `{ error }` with a message written for the person using the app, shown in a toast. 400 also carries Zod `issues`.

| Status | When                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| 400    | Body or query breaks its schema, or body id ≠ path id                                                       |
| 401    | No bearer token, or Firebase rejects it ("Your sign-in has expired. Sign in again.")                        |
| 403    | Not a registered staff member, archived, or holds none of the route's pairs; row rules                      |
| 404    | No such route or record                                                                                     |
| 409    | Postgres foreign-key (23503) or unique (23505) breach; business conflicts (e.g. id owned by another record) |
| 500    | Anything else: generic message to the client, detail logged with `logger.error`                             |

### Function configuration

- `DATABASE_URL`: from the root `.env` (handed to the emulator by `npm run dev`) or `functions/.env.<projectId>`, written by the deploy workflow.
- `STORAGE_BUCKET`: the bucket staff photo URLs must point at, written by the deploy workflows from the web app's bucket setting; without it new photos are refused. The emulator accepts its own Storage host instead.
- `FUNCTIONS_REGION`: default `us-central1`; the web app's `VITE_FUNCTIONS_REGION` must match.
- `functions/src/admin.ts` initialises the Admin SDK (token checks, staff sign-in creation) and is its only use.
- `POST /dev/seed` answers only when `FUNCTIONS_EMULATOR` or `AGENCYOS_LOCAL_API` is `true`.

## 7. Route catalogue

Every route in `functions/src/api/routes/` (72). Access lists pairs of which **any one** is enough; `staff` = any signed-in staff member. Tables behind each are in [Database §5](DATABASE.md#5-access-matrix).

### Session and admin

| Route                                         | Access                   | Body → Answer                                         |
| --------------------------------------------- | ------------------------ | ----------------------------------------------------- |
| `GET /me`                                     | `staff`                  | → `{ staff, permissions, leaveAllowances, features }` |
| `GET /admin/<kind>`                           | `staff`                  | → `{ <kind>: [...] }`                                 |
| `POST /admin/<kind>`, `PUT /admin/<kind>/:id` | the kind's manage action | `{ item }` → `{ item }`                               |
| `DELETE /admin/<kind>/:id`                    | the kind's manage action | → 204, archives                                       |

| Kind          | Item                                                                            | Manage action                |
| ------------- | ------------------------------------------------------------------------------- | ---------------------------- |
| `teams`       | `{ id, name, archived? }`                                                       | `admin` `manage_teams`       |
| `offices`     | `{ id, name, regionId, archived? }`                                             | `admin` `manage_locations`   |
| `regions`     | `{ id, name, archived? }`                                                       | `admin` `manage_locations`   |
| `sectors`     | `{ id, name, archived? }`                                                       | `admin` `manage_sectors`     |
| `roles`       | `{ id, roleName, band, hourlyRate, dailyRate?, effectiveDate, archived? }`      | `admin` `manage_roles`       |
| `permissions` | `{ id, name, access, archived? }`; `access` is `{ page: { enabled, actions } }` | `admin` `manage_permissions` |

Archiving is not blocked while other records use the item; a save pointing at a missing record is a 409.

### Staff

| Route                             | Access                                              | Body → Answer                                                                                                                                                                                                                                                                          |
| --------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /staff`                      | `staff`                                             | → `{ staff }`                                                                                                                                                                                                                                                                          |
| `GET /staff/rates`                | `staff`                                             | `?staffId` → `{ rates }`                                                                                                                                                                                                                                                               |
| `GET /staff/allowances`           | `staff`                                             | `?staffId` → `{ allowances }`                                                                                                                                                                                                                                                          |
| `POST /staff`                     | `admin` `manage_staff`                              | `{ staff, config: { hourlyRate, weeklyCapacity, targetUtilization }, effectiveDate, password? }` → `{ staff, signIn? }`. With a password (8+), creates the Firebase sign-in: `signIn` is `created`, `exists` (links at first sign-in) or `failed` with a message (profile still saved) |
| `PUT /staff/:id`                  | `admin` `manage_staff`                              | same → `{ staff }`; adds a `staff_rate` row when rate or capacity changed                                                                                                                                                                                                              |
| `PUT /staff/:id/allowances/:year` | `leave` `manage_allowances`, `admin` `manage_staff` | `{ allowance: { year, base, brought, sold, carryOver } }` → 204                                                                                                                                                                                                                        |
| `PUT /staff/:id/avatar`           | `my_data` `edit_avatar`, `admin` `manage_staff`     | `{ avatarUrl }` → 204; own photo only unless `manage_staff`; 400 unless the URL is a `profile_pictures/` upload in `STORAGE_BUCKET`                                                                                                                                                    |
| `PUT /staff/:id/team`             | `admin` `manage_teams`, `admin` `manage_staff`      | `{ teamId }` (empty = none) → 204                                                                                                                                                                                                                                                      |
| `DELETE /staff/:id`               | `admin` `manage_staff`                              | → 204, archives                                                                                                                                                                                                                                                                        |

### Leave and hardware

Reading your own leave or hardware is open with `my_data` `view`. Reading others' leave needs `view_reports`, `approve_reports`, `view_department`, `view_everyone`, `approve_everyone` or `manage_allowances` (own-leave actions are not enough: sick leave is health data). Others' hardware needs `hardware` `view`.

| Route                                             | Access                                                                                   | Body → Answer                                                                                                             |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /leave/requests`                             | see above                                                                                | `?staffId` → `{ requests }`                                                                                               |
| `POST /leave/requests`, `PUT /leave/requests/:id` | `leave` `request_own`, `edit_own`, `approve_reports`, `approve_everyone`, then row rules | `{ request: { id, staffId, startDate, endDate, totalHours, leaveType, status } }` → `{ request }`                         |
| `DELETE /leave/requests/:id`                      | same                                                                                     | → 204, removes the row                                                                                                    |
| `GET /hardware`                                   | `hardware` `view`, or `my_data` `view` for own                                           | `?staffId` → `{ hardware }`                                                                                               |
| `POST /hardware`                                  | `hardware` `manage_inventory`                                                            | `{ item: { id, name, serialNumber, type, officeId, assignedUserId?, purchaseDate?, condition, archived? } }` → `{ item }` |
| `PUT /hardware/:id`                               | `hardware` `manage_inventory`, `allocate`, `checkout`, `checkin`, then row rules         | same → `{ item }`                                                                                                         |
| `DELETE /hardware/:id`                            | `hardware` `manage_inventory`                                                            | → 204, archives                                                                                                           |

Row rules (`functions/src/api/peopleOpsRules.ts`, mirroring `src/utils/leaveRules.ts`; admins pass all but reviewing their own request): without `approve_everyone` a caller may only create their own request as `Pending`; `staffId` never changes (409); a status change is a review of a `Pending` request that isn't the caller's own, needing `approve_everyone` or `approve_reports` as line manager; changing dates, hours or type, or withdrawing, needs `edit_own` on your own `Pending` request; a reviewer can't change dates while approving. Without `manage_inventory`, a hardware `PUT` may only check out an available item to the caller (`checkout`), return the caller's own (`checkin`), or do either for anyone (`allocate`).

### Projects and quotes

| Route                                      | Access                                                          | Body → Answer                                                                                                                                                                                                                |
| ------------------------------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /projects`, `GET /projects/:id`       | `projects`, `crm`, `resources`, `dashboard` or `my_data` `view` | `?organisationId` → `{ projects }` / `{ project }`, with `approvedRevenue` and `decidedAt`                                                                                                                                   |
| `POST /projects`, `PUT /projects/:id`      | `projects` `create_project`, `edit_project`                     | `{ project }` → `{ project }`, delivery and relationship fields (people, lead, strategic value, tags, answers) together; a new project needs at least one person (400 otherwise). A status change sets or clears `decidedAt` |
| `PUT /projects/:id/status`                 | same                                                            | `{ status }` → `{ project }`; sets or clears `decidedAt`                                                                                                                                                                     |
| `PUT /projects/:id/notes`                  | `projects` `edit_project`, `create_quote`                       | `{ kind: 'briefing' \| 'closeout', notes }` → `{ project }`                                                                                                                                                                  |
| `GET /projects/:id/expenses`               | `projects` `view_financials`, `view`                            | → `{ expenses }`                                                                                                                                                                                                             |
| `POST /projects/:id/expenses`              | `projects` `edit_project`, `create_quote`                       | `{ expense: { id, projectId, description, amount, date, category } }` → 204; an id on another project is a 409                                                                                                               |
| `DELETE /projects/:id/expenses/:expenseId` | same                                                            | → 204, removes the row                                                                                                                                                                                                       |
| `GET /quotes`, `GET /quotes/:id`           | `projects` `view`                                               | `?projectId` → `{ quotes }` / `{ quote }`                                                                                                                                                                                    |
| `POST /quotes`, `PUT /quotes/:id`          | `projects` `create_quote`, `approve_quote`                      | `{ quote }` → `{ quote }`; changing status or creating as `Approved` needs `approve_quote`                                                                                                                                   |
| `POST /quotes/:id/approve`                 | `projects` `approve_quote`                                      | → 204; also moves a `Lead`/`Quoting`/`With Client` project to `Active`                                                                                                                                                       |
| `GET /quote-templates`                     | `projects` `view`                                               | → `{ quoteTemplates }`                                                                                                                                                                                                       |

### Resourcing

| Route                                       | Access                                     | Body → Answer                                                                                                            |
| ------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `GET /allocations`                          | `staff`                                    | `?projectId`, `?staffId` → `{ allocations }`                                                                             |
| `POST /allocations`, `PUT /allocations/:id` | `resources` `manage_allocations`, `manage` | `{ allocation: { id, projectId, staffId, hours, startDate, endDate, status, billableType, notes? } }` → `{ allocation }` |
| `DELETE /allocations/:id`                   | same                                       | → 204, removes the row                                                                                                   |
| `GET /timesheets`                           | `staff`                                    | → `{ timesheets }` (no write route; seed only)                                                                           |

### CRM

| Route                                               | Access                                               | Body → Answer                                                                               |
| --------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /crm/organisations`, `/:id`                    | `projects`, `crm`, `resources` or `dashboard` `view` | → `{ organisations }` / `{ organisation }`                                                  |
| `GET /crm/people`, `/:id`                           | `crm` `view`                                         | `?ids` (≤ 500) → `{ people }` / `{ person }`                                                |
| `GET /crm/projects`, `/:id`                         | `crm` `view`                                         | `?ids` → `{ projects }` / `{ project }`                                                     |
| `PUT /crm/organisations/:id`                        | `crm` `edit_organisation`, `create_organisation`     | `{ organisation }` → `{ organisation }` (upsert)                                            |
| `PUT /crm/people/:id`                               | `crm` `manage_contacts`, `edit_organisation`         | `{ person, fields? }` → `{ person }` (upsert; `fields` limits the save)                     |
| `POST /crm/write-sets`                              | `crm` `log_activity`                                 | `CrmWriteSet` (≤ 200 records) → 204; logs completed/reopened                                |
| `GET /crm/activity/timeline`                        | `crm` `view`                                         | `kind`, `id`, `includeSubUnits`, `pageSize`, `afterDate`+`afterId` → `{ items, next? }`     |
| `GET /crm/activity/timeline/count`                  | same                                                 | `from`+`to`? → `{ count }`                                                                  |
| `GET /crm/activity/touchpoints/:id`, `/actions/:id` | same                                                 | → `{ touchpoint }` / `{ action }`                                                           |
| `GET /crm/activity/actions`                         | same                                                 | `touchpointIds` (≤ 500) → `{ actions }`                                                     |
| `GET /crm/activity/actions/:id/updates`             | same                                                 | → `{ updates }` (oldest first)                                                              |
| `POST /crm/activity/actions/:id/updates`            | `crm` `log_activity`                                 | `{ body }` → `{ updates }`; written as the caller                                           |
| `GET /crm/activity/overdue/count`                   | same                                                 | `unitId`, `includeSubUnits`, `today` → `{ count }`                                          |
| `GET /crm/activity/overdue`                         | same                                                 | `today`, scope? → `{ items, total }` (≤ 101 rows)                                           |
| `GET /crm/activity/mine/overdue`                    | same                                                 | `today` → `{ actions }` (caller's own, capped)                                              |
| `GET /crm/activity/mine/counts`                     | same                                                 | `today` → `{ open, overdue }`                                                               |
| `GET /crm/activity/field-usage/:fieldId`            | same, or `admin` `manage_config`                     | → `{ records, multiValued }`                                                                |
| `POST /crm/lists/touchpoints`                       | `crm` `view`                                         | `{ filters, pageSize, cursor?, today }` → `{ items, nextCursor?, total, truncated: false }` |
| `POST /crm/lists/actions`                           | `crm` `view`                                         | same shape, for the caller                                                                  |
| `POST /crm/insights/activity`                       | `crm` `view`                                         | `InsightsActivityInput` → `InsightsActivity`                                                |

### Settings

| Route                                          | Access                              | Body → Answer                                          |
| ---------------------------------------------- | ----------------------------------- | ------------------------------------------------------ |
| `GET /settings/features`                       | `staff`                             | → `{ features }` (disabled runtime feature keys)       |
| `PUT /settings/features`                       | `admin` `manage_config`             | `{ features }` → `{ features }`                        |
| `GET /settings/config-lists/:key`              | `crm`, `admin` or `projects` `view` | → `{ items }` by `order`, then id                      |
| `GET /settings/custom-fields`                  | same                                | → `{ fields }`, each with `options`                    |
| `PUT /settings/config-lists/:key/order`        | `admin` `manage_config`             | `{ orderedIds }` → `{ items }`                         |
| `PUT /settings/config-lists/:key/:id`          | `admin` `manage_config`             | `{ item }` → `{ item }`                                |
| `POST /settings/config-lists/:key/:id/archive` | `admin` `manage_config`             | `{ archived }` → `{ item }`                            |
| `PUT /settings/custom-fields/:id`              | `admin` `manage_config`             | `{ field }` (settings only) → `{ field }` with options |
| `DELETE /settings/custom-fields/:id`           | `admin` `manage_config`             | → `{ deleted: id }`; cascades options and answers      |

`:key` is `touchpointTypes`, `relationshipLevels`, `importanceLevels`, `playbookSections`, `tagGroups`, `tags`, or `cf_<fieldId>` (a custom field's options); anything else is a 400. Known gap: the custom-field admin still loads the CRM store, so an admin without `crm` `view` sees a failed load there.

### Development

| Route            | Access                                                                   | Answer                            |
| ---------------- | ------------------------------------------------------------------------ | --------------------------------- |
| `POST /dev/seed` | `admin` `view`; 404 outside the emulator and local API; 409 on real data | `{ seeded }`: row count per table |

## 8. Environments and deployment

### Environments

| Environment         | Web and API                                                                                                                                                                                    | Database                           | Settings                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------ |
| Local               | `npm run dev`: Auth, Functions and Storage emulators for `demo-agencyos` (UI at http://127.0.0.1:4000; data kept in `.firebase-emulator-data/`)                                                | Your dev Supabase project (`.env`) | `.env`, the only local settings file |
| Local, no emulators | `npm run dev:local`: real API routes on a Node server (port 5005, `LOCAL_API_PORT`) over PGlite, migrated and seeded at every start; pick a sample staff member to sign in; no Auth or Storage | In memory                          | none                                 |
| UAT                 | Firebase, deployed from `uat`                                                                                                                                                                  | UAT Supabase project               | `uat` GitHub environment             |
| Production          | Firebase, deployed from `main`                                                                                                                                                                 | Production Supabase project        | `production` GitHub environment      |

Emulator ports are in `firebase.json` (Auth 9099, Functions 5001, Storage 9199). The Storage emulator enforces `storage.rules`. No command runs local code against a deployed project; to try API code on UAT data, run `npm run dev` with the UAT `DATABASE_URL` set in the shell for that run.

### Pipeline

- `checks.yml` runs on every pull request and before every deploy (no secrets needed): app tests, Functions type check, database tests on PGlite, `drizzle-kit check`, schema-drift and destructive-migration checks. See [Testing](TESTING.md#ci).
- `deploy.yml`: a push to `main` deploys `production`, to `uat` deploys `uat`; other branches deploy nothing. It runs the checks, applies pending migrations, then deploys Hosting, Functions and the Storage rules. A deploy never resets tables or reloads data. If the database can't be reached (for example a paused Supabase project), the migration step only warns and the deploy continues; re-run it once the database is back, or code that needs a new migration will fail. Any other migration error stops the deploy.
- Deploy only this way, never `firebase deploy` from a machine. Change a deployed database only through migrations; browse it in the Supabase Table Editor.

### Turning an environment on

1. **Firebase project** (Blaze plan) with Authentication → Email/Password on and a web app added. Under Authentication → Settings → User actions, turn **Enable create (sign-up) off** (required: the API links a new sign-in to the staff member with the same email). Set up Storage in production mode in the `FUNCTIONS_REGION` region. If adding staff reports that Firebase Auth refused the sign-in, give the default compute service account **Firebase Authentication Admin**. Add any custom domain under Authentication → Settings.
2. **Google Cloud APIs:** enable Cloud Functions, Cloud Run Admin, Cloud Build, Artifact Registry, Eventarc and Firebase Extensions:

   ```powershell
   gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com eventarc.googleapis.com firebaseextensions.googleapis.com --project <project-id>
   ```

3. **Deploy service account** with a JSON key and these roles: Firebase Hosting Admin; Firebase Rules Admin; Cloud Storage for Firebase Admin; Cloud Functions Admin; Cloud Run Admin; Artifact Registry Administrator; Cloud Build Editor; Service Account User; Firebase Authentication Admin (debug sign-ins). Add any role a failed deploy names and re-run.
4. **GitHub environment** `uat` or `production`, deployment branches limited to the matching branch; production has required reviewers.
5. **Variables:** `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET` (the Storage rules deploy to it), `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `FUNCTIONS_REGION` (e.g. `europe-west2`), `ALLOW_DEBUG_LOGINS` (`true` on UAT only), and optional `AUTH_PROVIDERS` (comma-separated `google,email`; defaults to both when unset).
6. **Secrets:** `FIREBASE_SERVICE_ACCOUNT` (the whole JSON key), `DATABASE_URL` (session pooler, port 5432), `DEBUG_ACCOUNT_PASSWORD` (UAT only; built into the page, so never a real password).
7. **Supabase:** turn the Data API off (Integrations → Data API → Enable Data API). Only the Function connects, directly to Postgres.

**Debug sign-ins.** With `ALLOW_DEBUG_LOGINS=true`, the login page shows one-click sign-ins for the sample staff and every deploy creates or resets their Firebase accounts with `DEBUG_ACCOUNT_PASSWORD` (`npm run auth:debug-users`); the deploy stops if the secret is missing. With it off, every deploy disables those sign-ins. They are admin accounts and the password is in the public bundle: turn it off and replace the sample data before real data goes in.

**A new database** starts empty; the next deploy creates its tables. To load sample data yourself (this **empties every table**; check the URL):

```powershell
$env:DATABASE_URL = '<that database URL>'; npm run db:migrate; npm run db:seed -- --confirm-empty; Remove-Item Env:DATABASE_URL
```

### A private company copy

GitHub forks of a public repo can't be private, so a company copy is a separate private repo tracking this one as `upstream`, never edited directly:

```sh
git clone https://github.com/TomGreener91/AgencyOS.git cd-agencyOS
cd cd-agencyOS
git remote rename origin upstream
git remote add origin https://github.com/<org>/cd-agencyOS.git
git push -u origin main
```

Set up its `uat` and `production` environments as above and create the `uat` branch once (`git checkout -b uat`, `git push -u origin uat`). To take a release, bring it into `uat`, then promote:

```sh
git checkout uat
git pull upstream main
git push              # deploys UAT
git checkout main
git merge --ff-only uat
git push              # deploys production, once approved
```

### Releases and instances

semantic-release tags each releasable push to `main` in this repository (no commit, so `uat` never diverges), and the footer shows the latest tag behind the build. A failed release does not block the deploy. Another repository can deploy its own instance by calling `deploy-instance.yml` pinned to a tag, with its settings, secrets and an optional `branding/` folder (`branding.json`, `icon.svg`, `favicon.svg`; settings in [`@greener-games/vite-branding`](https://github.com/TomGreener91/vite-branding#the-branding-folder)). While this repository is private the caller must pass `agencyos_token`, a token that can read it; a caller in another account also needs the workflow to be public. It never runs on a pull request. A caller that keeps its secrets on a GitHub environment names it in `environment`.

## 9. Cross-cutting concerns

| Concern       | Approach                                                                                                                                                                                                                                                                                          | Detail                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Security      | Server-side authorisation on every route; validated input; secrets only in env                                                                                                                                                                                                                    | [Security](SECURITY.md)                       |
| Accessibility | Shared primitives carry ARIA patterns; lint rules; WCAG 2.2 AA                                                                                                                                                                                                                                    | [Accessibility](ACCESSIBILITY.md)             |
| Design        | Tokens → semantic classes → shared components                                                                                                                                                                                                                                                     | [Design system](DESIGN_SYSTEM.md)             |
| Errors        | API `{ error }` messages; UI shows a toast, banner or inline error; never silent                                                                                                                                                                                                                  | [Code style](CODE_STYLE.md#errors)            |
| Logging       | `logger` in the app (no `console.log`); `firebase-functions` logger in the API; never tokens or personal data                                                                                                                                                                                     | [Code style](CODE_STYLE.md#logging)           |
| Performance   | Paged lists, SQL counts, indexes with tests, lazy routes, immutable asset caching, five-minute activity cache                                                                                                                                                                                     | [Database §7](DATABASE.md#7-how-data-is-read) |
| Configuration | Company values in Admin tables; global runtime page/tab/element toggles in `app_setting` (**Admin › Features**, defined in `src/constants/features.ts` & `src/constants/featureTree.ts`); environment values in `.env` / GitHub environments; CRM defaults fixed for now (inactive after 60 days) | [PRD](PRD.md#2-principles)                    |

## 10. Decision log

Add a row when you make a choice someone might later question. Earlier design specs (the CRM scale design, the Postgres migration) were removed on 2026-12-07 and are in git history.

| Date       | Decision                                                                                                                                             | Why                                                                                                                                                                                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-28 | Levels (relationship, importance 0–5) replace scores, tiers and journey stages                                                                       | Simpler to understand and to set                                                                                                                                                                                                                                                                          |
| 2026-11-30 | CRM must scale to thousands of records; paged API reads, no whole activity loads                                                                     | Pilot data will grow beyond what the browser can hold                                                                                                                                                                                                                                                     |
| 2026-12-01 | Move from Firestore to Postgres behind one Function (Drizzle)                                                                                        | Relational data, SQL aggregation for Insights, one place for access rules                                                                                                                                                                                                                                 |
| 2026-12-01 | Store current state only; drop level and role history                                                                                                | Simpler UI and code; history can return as its own table                                                                                                                                                                                                                                                  |
| 2026-12-01 | Data names match the UI (organisation, person, touchpoint)                                                                                           | Easier to debug and review data                                                                                                                                                                                                                                                                           |
| 2026-12-07 | Drop the project "influenced" flag and `involved_at`; add `decided_at`; a project's relationship fields save with the project and need a person      | With every project linked to its people, nearly every project passed the influenced rule. Won, win rate and top people measure what relationships bring in. Saving the relationship fields with the project needs `projects` edit rights instead of `crm` ones                                            |
| 2026-12-18 | Always grant `my_data` `view`; fold `touchpoints` permissions into `crm` (`log_activity`); store global page/tab/element visibility in `app_setting` | Every staff member should always reach their own profile on sign-in; touchpoints and actions live inside CRM so splitting their permissions caused broken half-states; storing runtime feature toggles in `app_setting` lets admins tailor deployments (e.g. hiding CRM projects/revenue) without forking |
| —          | In-house UI primitives, no component library                                                                                                         | Consistent look, control of accessibility and RTL, small bundle                                                                                                                                                                                                                                           |
| —          | Tailwind logical properties only                                                                                                                     | Right-to-left support without rework                                                                                                                                                                                                                                                                      |
| —          | Deploy only from CI; migrations only through Drizzle                                                                                                 | Repeatable environments; destructive changes reviewed                                                                                                                                                                                                                                                     |
| 2026-12-23 | RLS on every table, no policies; the API is still the only database client                                                                           | Supabase serves `public` through its Data API, which bypasses the API. Access rules stay in one place, shared with the browser's `canAccess`                                                                                                                                                              |
