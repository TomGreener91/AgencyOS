# Postgres migration, plan 1: the full schema and the CRM

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put every module's tables in Postgres, then move the whole CRM (organisations, people, project relationships, touchpoints, actions, lists, Insights, config lists and custom fields) onto the `api` Function. Delete the Firestore triggers, background jobs, Rebuild and reference sync the CRM needed.

**Architecture:** The browser keeps its current service signatures (`crmActivity.service`, `crmLists.service`, `crmInsights.service` and the CRM methods of `IDataProvider`) and swaps their insides for calls to the `api` Function. That keeps stores, composables and screens nearly unchanged. Each API route checks the caller, validates input with Zod, runs SQL from `functions/src/db/queries/` or `functions/src/db/writes/`, and returns the app's own types. Every value that triggers used to derive is computed in the query.

**Tech Stack:** Postgres 17 (Supabase in development), Drizzle ORM and Drizzle Kit, node-postgres, Zod, Firebase Functions v2 `onRequest`, Firebase Admin Auth, PGlite and Vitest for tests, Vue 3 and Pinia.

**Spec:** `docs/superpowers/specs/2026-12-01-postgres-migration-design.md`. This plan covers its effort-table steps 2 and 3. Later plans: plan 2 covers projects, quotes, expenses, allocations and timesheets (step 4). Plan 3 covers staff, leave, rates, hardware, permissions, sign-in mapping and Storage (step 5). Plan 4 covers Cloud SQL, secrets, backups and deploy (step 6).

## Global Constraints

- **Branch:** `feat/postgres-crm`, cut from `spike/postgres`. Don't touch `main` until the user chooses how to finish.
- **The browser never talks to Postgres.** Every read and write goes through `api` (`functions/src/api/`), and every route calls `authorise` first.
- **Plain Postgres only.** No Supabase client, keys or Supabase-only features. `DATABASE_URL` is read only from `functions/.env.local`, and it is never printed, logged or committed.
- **Each fact is stored once.** No column holds a value another table can produce. Derived values (`lastTouchpointAt`, `nextStepDueAt`, `firstTouchpointAt`, `firstMeetingAt`, organisation `lastTouchpointAt`, `scopeIds`, `unitIds`, `hasOpenActions`, `touchpointSubject`, `open`, `completedOnTime`, `influenced`, `approvedRevenue`, `answeredFieldIds`, `multiValuedFieldIds`, `fieldValueKeys`) are computed when read. `syncAt` disappears.
- **"None" is `null`.** The API turns `''` into `null` for every optional reference and date on the way in, using one shared helper.
- **Dates and timestamps round-trip exactly.** `date` columns travel as `YYYY-MM-DD`. Timestamp columns travel as the ISO strings the app writes (`2026-12-02T09:30:00.000Z`), never as Postgres's `2026-12-02 09:30:00+00`.
- **Ids stay strings** (`pp_riv_1`). Join tables are unordered sets, and the API returns their ids sorted ascending.
- **Schema changes** go through `functions/src/db/schema.ts`, then `npm run db:generate` (in `functions/`), never hand-edited SQL. Each migration is committed with its schema change.
- **Tests:** query and API tests run on PGlite (`npm run test:db` in `functions/`), browser tests on Vitest (`npm test` at the root). Every list or lookup query gets an index test (see Task 3). Before a task is done, run `npm run db:check` against Supabase when the task adds a query to it.
- **Docs in the same commit:** each task that changes a table, field, query path or Function updates `docs/postgres-data-model.md` (created in Task 1) and `docs/crm-data-reference.md`.
- **Repo rules:** AGENTS.md applies: no `console.log` (use `logger`), a one-line JSDoc on every export, `<template>` then `<script setup lang="ts">` in SFCs, logical CSS properties, and visible error feedback. Conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`), under the user's git identity, with no AI attribution.
- **Transition (development only):** until plans 2 and 3 land, staff, projects and quotes are also still written to Firestore by their own modules. A project or staff member created in the app after seeding exists only in Firestore, and the CRM can't link to it. Reseed both stores together (Task 2 wires the Maintenance page to do this). There is no live data.

## Review Focus

1. **`''` for "none" from the browser.** An organisation saved with `sectorId: ''`, `regionId: ''` or `parentId: ''`, or a person with `organisationId` set and `regionId: ''`, must store `null` and succeed, never fail a foreign key. Tested in Task 4.
2. **A write set that fails half-way.** If one action in a touchpoint save points at an unknown person, nothing from that save is written. Tested in Task 7.
3. **Timestamps and dates keep their exact text.** A touchpoint on `2026-03-29` (the UK clock-change day) and an action completed at `2026-03-29T00:30:00.000Z` come back exactly as sent. Tested in Task 3 (reads) and Task 7 (writes).
4. **Search text with `%`, `_` or `'`.** A Touchpoints or Actions search for `50%` matches only rows containing the literal `50%`. Tested in Task 8.
5. **A loop in the organisation tree.** If bad data makes a unit its own ancestor, the sub-unit query still ends and returns each unit once. Tested in Task 6.

---

### Task 1: The full schema and seed for every module

**Files:**

- Modify: `functions/src/db/schema.ts`
- Generate: `functions/db/migrations/0002_*.sql` (Drizzle Kit names it)
- Modify: `functions/src/db/seed.ts`
- Test: `functions/test/db/seed.test.ts`
- Create: `docs/postgres-data-model.md`

**Interfaces:**

- Consumes: the spike's 32 tables and `seedSample(db): Promise<Record<string, number>>`.
- Produces: new tables `team`, `office`, `role`, `leave_request`, `leave_allowance`, `hardware`, `quote_group`, `quote_version`, `quote_template`, `project_expense`. The full `project` columns (`description`, `status`, `startDate`, `dueDate`, `estimatedBudgetValue`, `defaultUpliftMultiplier`, `isExternal`, `color`, `briefingNotes`, `closeoutNotes`, `closureType`, `closureReason`, `createdAt`). The full `staff` columns from the spec's Team table. Exported Drizzle tables named in camelCase after each table (`t.quoteVersion`, `t.leaveRequest`, …). `seedSample` returns a count for every table.

- [ ] **Step 1: Write the failing test.** In `seed.test.ts`, add `it('loads every sample record of every module')`. For each `SeedDataset` key in `src/data/initialData.ts` (`TEAMS`, `OFFICES`, `ROLES`, `LEAVE_REQUESTS`, `HARDWARE`, `QUOTES`, `QUOTE_TEMPLATES`, `PROJECT_EXPENSES`, `STAFF_HISTORY`, plus the spike's), assert `counts[table]` equals the source array's length. For quotes, each `Quote` becomes one `quote_group` and one `quote_version` row per version. Add `it('keeps a quote version\'s content as one snapshot')`: read one version back, and its `content` equals the source version's sections, items, percentage items, expenses and config.
- [ ] **Step 2: Run it:** `npm run test:db -- seed` (in `functions/`). Expected: FAIL, unknown table or missing count.
- [ ] **Step 3: Add the tables** in `schema.ts` from the spec's "Projects and quotes" and "Team, settings and assets" tables. Use `jsonb` for `quote_version.content`, `quote_template.content`, `role` rates and `permission.access`. Add foreign keys to `staff`, `project` and `office`. Leave allocation's `project_id` nullable, as the spike decided. Add indexes on every foreign key column used in a `WHERE` (`quote_group.project_id`, `quote_version.group_id`, `project_expense.project_id`, `leave_request.staff_id`, `hardware.assigned_to`).
- [ ] **Step 4: Generate the migration:** `npm run db:generate`. Expected: one new SQL file creating the tables and adding the columns.
- [ ] **Step 5: Extend `seedSample`** to insert the new tables in dependency order, using the existing `ref()`, `required()` and `pairs()` helpers.
- [ ] **Step 6: Run the tests:** `npm run test:db`. Expected: PASS, all existing tests too.
- [ ] **Step 7: Apply to Supabase and reseed:** `npm run db:migrate && npm run db:seed`. Expected: the counts print and match the test's.
- [ ] **Step 8: Write `docs/postgres-data-model.md`:** a Mermaid ER diagram of every table, a one-line purpose per table, and a "where new data goes" section. Add the retired Firestore names and what replaced them. Link it from `docs/firestore-data-model.md`, and mark the CRM collections there as "moving to Postgres".
- [ ] **Step 9: Commit:** `feat: add every module's tables to the postgres schema and seed`.

### Task 2: The API foundation: methods, bodies, access rules and errors

**Files:**

- Create: `functions/src/api/router.ts`
- Create: `functions/src/api/routes/dev.ts`
- Modify: `functions/src/api/index.ts`, `functions/src/api/access.ts`
- Create: `functions/src/db/values.ts`
- Modify: `src/services/api.service.ts`, `src/services/api.service.test.ts`
- Modify: `src/services/devSeed.service.ts`
- Test: `functions/test/db/api.test.ts`, `functions/test/db/values.test.ts`

**Interfaces:**

- Consumes: `authorise`, `ApiError`, `handleApiRequest`.
- Produces:
  - `type Access = Array<[PermissionId, PermissionAction]>`. The caller passes if any pair passes `canAccess`.
  - `authorise(db, authorization, access: Access): Promise<Caller>`. This replaces the `(pageId, action)` form.
  - `type Route<Body> = { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; pattern: RegExp; access: Access; body?: z.ZodType<Body>; run: (ctx: RouteContext<Body>) => Promise<unknown> }`, with `RouteContext<Body> = { db: Db; caller: Caller; params: string[]; query: Request['query']; body: Body }`.
  - `defineRoutes(...groups: Route<any>[][]): Route<any>[]`.
  - `ApiError.status` adds `409`.
  - Postgres errors map to responses: `23503` (foreign key) becomes 409 "Something this refers to no longer exists. Refresh and try again.", and `23505` (unique) becomes 409 "That already exists."
  - `values.ts`: `none(value: string | undefined | null): string | null` (turns `''` into `null`), `isoTimestamp(value: string | null): string | undefined` (turns a Postgres timestamp text into `toISOString()` form) and `timestampColumn` (a Drizzle `customType` that reads ISO strings back). Every later task uses these.
  - Browser: `apiSend<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T>`. It has the same token, retry and error rules as `apiGet` and sends `Content-Type: application/json`.
  - `POST /dev/seed` (access `admin.view`) runs `seedSample`. It answers 404 unless `process.env.FUNCTIONS_EMULATOR === 'true'`.

- [ ] **Step 1: Write the failing tests.** In `api.test.ts`:
  - `it('runs a PUT route with a validated JSON body')`, using a test-only route group passed to `handleApiRequest`.
  - `it('answers 400 when the body breaks its schema')`.
  - `it('lets in a caller who has any one of the route\'s permissions')`.
  - `it('answers 409 with a readable message on a foreign-key violation')`.
  - `it('hides the dev seed route outside the emulator')`.

  In `values.test.ts`:
  - `none('')` is `null`, and `none('x')` is `'x'`.
  - A row written with `'2026-03-29T00:30:00.000Z'` reads back as exactly that string through `timestampColumn`.

  In `api.service.test.ts`:
  - `it('sends a JSON body with the sign-in token')`.
  - `it('retries a refused send once with a fresh token')`.

- [ ] **Step 2: Run them:** `npm run test:db -- api values` and `npm test -- api.service`. Expected: FAIL.
- [ ] **Step 3: Implement** `router.ts`, the `authorise` change, the error mapping in `handleApiRequest`, `values.ts`, `apiSend` and `routes/dev.ts`. Change `handleApiRequest(req, res, db, routes = ROUTES)` so tests can pass their own routes. Switch the spike's two routes to `access: [['crm', 'view']]`. Replace the spike's `timestamp(mode: 'string')` helper in `schema.ts` with `timestampColumn`, then run `npm run db:generate`. Expected: no SQL change, or an empty migration; delete an empty one.
- [ ] **Step 4: Wire the Maintenance seed.** In `seedSampleData`, after the Firestore seed, when `usingEmulators`, call `apiSend('POST', '/dev/seed')`. Show the result through the existing toast path.
- [ ] **Step 5: Run the tests:** `npm run test:db && npm test -- api.service`. Expected: PASS.
- [ ] **Step 6: Commit:** `feat: give the api write methods, json bodies and any-of access rules`.

### Task 3: Reading organisations, people and projects from the API

**Files:**

- Create: `functions/src/db/records/crm.ts` (rows to app types)
- Create: `functions/src/api/routes/crm.ts`
- Create: `functions/test/db/explain.ts`
- Create: `src/services/apiData.service.ts`
- Modify: `src/services/data.service.ts`, `src/stores/crm.store.ts`, `src/composables/useReferenceRecord.ts`
- Delete: `src/services/referenceSync.service.ts`, `src/utils/referenceSync.ts`, `src/utils/referenceSync.test.ts`
- Test: `functions/test/db/crmRecords.test.ts`, `src/stores/crm.store.test.ts`

**Interfaces:**

- Produces, server:
  - `loadOrganisations(db, ids?: string[]): Promise<Organisation[]>`, with `ownerIds`, `tagIds` and `fields` from join and answer tables, and `lastTouchpointAt` as the latest touchpoint dated for the unit or any of its people.
  - `loadPeople(db, ids?: string[]): Promise<Person[]>`, with `sectorIds`, `supportingOwnerIds`, `tagIds`, `connections` and `fields`. It also includes `lastTouchpointAt`, `firstTouchpointAt`, `nextStepDueAt` and `firstMeetingAt` (a touchpoint whose type has `countsAsMeeting`), using `LEFT JOIN LATERAL` as in the spike's `peopleByLastTouched`.
  - `loadCrmProjects(db, ids?: string[]): Promise<Project[]>`. It includes `personIds`, `tagIds` and `fields`. `influenced` is true when some touchpoint involving one of the project's people is dated on or before `involvedAt`, the same rule as `isInfluenced` in `functions/src/recompute.ts`. `approvedRevenue` is `calculateApprovedProjectBudget` over the project's quote versions.
  - Routes, each with access `[['crm', 'view'], ['touchpoints', 'view']]`: `GET /crm/organisations`, `GET /crm/organisations/:id`, `GET /crm/people` (replaces the spike route; it takes an optional `ids` list, so the store can re-read the people a save affected), `GET /crm/people/:id`, `GET /crm/projects` and `GET /crm/projects/:id`. A single record that doesn't exist is a 404.
- Produces, test helper: `expectIndexScan(db: Db, query: SQL, table: string): Promise<void>`. It runs `SET LOCAL enable_seqscan = off` and `EXPLAIN (FORMAT JSON)`, then fails if `table` is read by a `Seq Scan`. Every later list or lookup query gets one such test.
- Produces, browser:
  - `class ApiDataProvider extends FirebaseDataProvider` overrides `getOrganisations`, `getOrganisationById`, `getPeople` and, in later tasks, every CRM method. `data.service.ts` instantiates it. Plans 2 and 3 move the remaining methods across, then drop the base class.
  - `crm.store`: `ensureLoaded()` loads organisations, people and projects once through `dataService`. `reload(kind?: 'organisations' | 'people' | 'projects')` re-reads after another browser's change. `stopReferenceSyncs` is removed, along with its `onBeforeSignOut` hook. A failed load shows the existing "Unable to load CRM data." toast.

- [ ] **Step 1: Write the failing tests.** In `crmRecords.test.ts`, on seeded PGlite:
  - `it('returns every sample organisation as stored, plus its last touched date')`. Each loaded record equals the `initialData` record once derived fields and `syncAt` are removed, comparing id lists as sorted sets. Its `lastTouchpointAt` equals the latest `date` among sample touchpoints whose `organisationId` is the unit or that include one of its people. That is the `unitIds` rule `recomputeUnit` used, with no ancestors.
  - `it('returns every sample person with the dates the triggers used to store')`. Compare with `derivePersonActivity` (`src/utils/crmDerived.ts`) over the seed's touchpoints and actions, with `meetingTypeIds(CONFIG_LISTS.touchpointTypes)`.
  - `it('marks a project influenced exactly when isInfluenced does')`.
  - `it('totals approved revenue as calculateApprovedProjectBudget does')`.
  - `it('returns a touchpoint dated on the clock-change day unchanged')` (Review Focus 3).
  - `it('reads people by organisation with an index')`, using `expectIndexScan` on `person`.

  In `crm.store.test.ts`:
  - `it('loads organisations, people and projects once for concurrent callers')`, with a mocked `dataService`.
  - `it('shows a toast when loading fails')`.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** `records/crm.ts`, the routes, `ApiDataProvider` and the store change. Delete the reference-sync files, and update every importer `tsc` flags (`useReferenceRecord` reads through `dataService.getOrganisationById` or `getPeople`).
- [ ] **Step 4: Run** `npm run test:db`, `npm test` and `npm run typecheck` (in `functions/`), plus `npx vue-tsc --noEmit` at the root. Expected: PASS, apart from the 8 type errors already in `ProjectDetailView.vue`, which are not this plan's.
- [ ] **Step 5: Check in the app.** Run the emulators and the dev server, and sign in as Ron Swanson. Organisations, People, an organisation's page and a person's page all show the seeded data, and the network tab shows `/crm/...` calls, not Firestore listeners.
- [ ] **Step 6: Commit:** `feat: read crm organisations, people and projects from postgres`. Update the docs in the same commit.

### Task 4: Saving organisations, people and project relationships

**Files:**

- Create: `functions/src/db/writes/crm.ts`
- Modify: `functions/src/api/routes/crm.ts`, `src/services/apiData.service.ts`, `src/services/crm.service.ts`
- Delete: `src/services/crmWriteOps.ts` and `src/services/crmWriteOps.test.ts` (Firestore update payloads), once nothing imports them
- Test: `functions/test/db/crmWrites.test.ts`

**Interfaces:**

- Consumes: `none()`, `Route`, the loaders from Task 3.
- Produces, server:
  - `saveOrganisation(tx, record: Organisation): Promise<void>`: an upsert that replaces `organisation_owner`, `organisation_tag` and `organisation_field_answer` for that record.
  - `savePerson(tx, record: Person, fields?: (keyof Person)[]): Promise<void>`. With `fields`, it writes only those columns and join sets.
  - `saveProjectRelationship(tx, record: Pick<Project, 'id' | 'personIds' | 'involvedAt' | 'strategicValue' | 'leadStaffId' | 'tagIds' | 'fields'>): Promise<void>`.
  - Routes:
    - `PUT /crm/organisations/:id`, with access `[['crm', 'edit_organisation'], ['crm', 'create_organisation']]`.
    - `PUT /crm/people/:id`, with access `[['crm', 'manage_contacts'], ['crm', 'edit_organisation']]` and body `{ person, fields? }`.
    - `PUT /crm/projects/:id/relationship`, with access `[['crm', 'edit_organisation'], ['crm', 'create_organisation']]`.
    - Each runs in one transaction and returns the reloaded record.
    - The body schemas live beside the routes, in `functions/src/api/schemas/crm.ts`. Unknown keys are stripped, and derived fields are ignored if sent.
- Produces, browser: `ApiDataProvider` overrides `addOrganisation`, `updateOrganisation`, `savePerson`, `updatePerson` and `updateProjectRelationship`, returning the server's record. `crm.store` puts the returned record in its list.

- [ ] **Step 1: Write the failing tests:**
  - `it('saves an organisation with blank references as nulls')` (Review Focus 1: `sectorId: ''`, `regionId: ''`, `parentId: ''`).
  - `it('replaces an organisation\'s owners, tags and answers')`.
  - `it('updates only the named person fields')`. Saving with `fields: ['jobTitle']` leaves `tagIds` and `fields` as stored.
  - `it('refuses a person save from staff without contact rights')`, which answers 403.
  - `it('rejects a person in an organisation that does not exist with a 409')`.
  - `it('saves a project\'s relationship without touching its budget or status')`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the writes, schemas, routes and browser overrides. `crm.service.savePersonRecord` and `saveOrganisationRecord` keep their signatures.
- [ ] **Step 4: Run** `npm run test:db && npm test`. Expected: PASS.
- [ ] **Step 5: Check in the app.** Edit an organisation (clear its sector), add a person, edit one field of a person and edit a project's pursuit details. Each change survives a page reload.
- [ ] **Step 6: Commit:** `feat: save crm organisations, people and project relationships through the api`.

### Task 5: Config lists and custom fields

**Files:**

- Create: `functions/src/db/records/settings.ts`, `functions/src/db/writes/settings.ts`, `functions/src/api/routes/settings.ts`
- Modify: `src/services/apiData.service.ts`
- Test: `functions/test/db/settings.test.ts`

**Interfaces:**

- Produces, server:
  - `loadConfigList(db, key: SystemListKey): Promise<ConfigItem[]>`, sorted by `order`.
  - `loadCustomFields(db): Promise<CustomFieldDefinition[]>`, with `options` from `custom_field_option`.
  - `saveConfigItem(tx, key, item)`, `archiveConfigItem(tx, key, id, archived)`, `reorderConfigList(tx, key, orderedIds)`, `saveCustomField(tx, field)` (keeps stored options when `field.options` is undefined) and `deleteCustomField(tx, id)`. Deleting a field cascades its options and answers.
  - `cf_<fieldId>` keys route to the field's options, as `firebase.service.ts` does today (`customFieldIdOf`).
  - Routes: `GET /settings/config-lists/:key` and `GET /settings/custom-fields` take access `[['crm', 'view'], ['touchpoints', 'view'], ['admin', 'view']]`. The writes are `PUT /settings/config-lists/:key/:id`, `POST /settings/config-lists/:key/:id/archive`, `PUT /settings/config-lists/:key/order`, `PUT /settings/custom-fields/:id` and `DELETE /settings/custom-fields/:id`, with access `[['admin', 'manage_config']]`.
- Produces, browser: `ApiDataProvider` overrides `getConfigList`, `saveConfigItem`, `archiveConfigItem`, `reorderConfigList`, `getCustomFields`, `saveCustomField` and `deleteCustomField`. `configLists.store` is unchanged.

- [ ] **Step 1: Write the failing tests:**
  - `it('returns each system list in order, as the sample data holds it')`.
  - `it('returns custom fields with their options')`.
  - `it('saves an option of a cf_ list onto its field')`.
  - `it('reorders a list')`.
  - `it('deleting a field removes its options and every answer to it')`.
  - `it('refuses config changes without manage_config')`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:db && npm test`. Expected: PASS.
- [ ] **Step 5: Check in the app.** In Admin's lists, rename a touchpoint type, reorder importance levels, add an option to a custom field and delete a test field. Each change survives a reload and shows in the CRM.
- [ ] **Step 6: Commit:** `feat: serve config lists and custom fields from postgres`.

### Task 6: Activity reads: timelines, counts, records and reminders

**Files:**

- Create: `functions/src/db/queries/activity.ts`, `functions/src/db/records/activity.ts`
- Modify: `functions/src/api/routes/crm.ts`, `src/services/crmActivity.service.ts`, `src/composables/useCrmReminders.ts`, `src/stores/crmActivity.store.ts`
- Test: `functions/test/db/activity.test.ts`, `src/composables/useCrmReminders.test.ts`

**Interfaces:**

- Consumes: the spike's recursive subtree CTE in `queries/crm.ts`. The spike's `GET /crm/organisations/:id/activity` route and `organisationActivity` query are replaced by `timelinePage` and `countTimeline`, and deleted along with their tests' route cases. Lift it into `unitSubtree(organisationId): SQL`, with a cycle guard: Postgres `CYCLE id SET is_cycle USING path`, or a visited-path check.
- Produces, server:
  - `loadTouchpoints(db, ids)` and `loadActions(db, ids)` return the app types: `personIds`, `internalAttendeeIds`, `projectIds`, `shownProjectIds`, `tagIds`, `fields` and `links`, and for actions `personIds`. Each also carries the values the browser still reads: touchpoint `hasOpenActions`, and action `open`, `completedOnTime` and `touchpointSubject`.
  - `timelinePage(db, subject: TimelineSubject, { pageSize, after?: TimelineCursor })`. A unit subject matches a touchpoint whose organisation is the unit (or in its subtree when `includeSubUnits`), or one of whose people belongs there. That is the rule `scopeFieldsFor` encoded.
  - `countTimeline(db, subject, range?)`, `countOpenOverdueActions(db, scope, today)`, `overdueActions(db, today, scope?)` (cap `INSIGHTS_OVERDUE_CAP + 1`, with a total), `ownOverdueActions(db, staffId, today)` (cap `OWN_OVERDUE_CAP`), `countOwnOpenActions`, `countOwnOverdueActions`, `actionsForTouchpoints(db, ids)` and `countFieldUsage(db, fieldId)` (touchpoints answering it, and those holding more than one option).
  - Routes, each with access `[['crm', 'view'], ['touchpoints', 'view']]`, all `GET` under `/crm/activity/...`: `timeline`, `timeline/count`, `touchpoints/:id`, `actions/:id`, `actions?touchpointIds=`, `overdue/count`, `overdue`, `mine/overdue`, `mine/counts` and `field-usage/:fieldId`. Query values are validated with Zod.
- Produces, browser: every export of `crmActivity.service.ts` keeps its name and signature but calls the API. `listenOwnOverdueActions(staffId, today, onChange, onError): Unsubscribe` becomes a poll: it fetches now, then every 5 minutes and when the window regains focus, and stops on unsubscribe. `crmActivity.store`'s cache `version` argument no longer receives `syncAt`, so callers pass `undefined`, and its "scope fields stamped later" comment and `dropUnits` stay as they are.

- [ ] **Step 1: Write the failing tests.** For each query, the result must equal the same answer computed from the seed arrays with the existing browser helpers, as the Firestore code did:
  - `it('pages a unit\'s timeline including sub-units and people elsewhere, newest first')`
  - `it('pages a person\'s timeline with a stable cursor')`
  - `it('counts a timeline within a range')`
  - `it('counts and lists overdue actions in a scope, earliest first, with the total beyond the cap')`
  - `it('counts one staff member\'s open and overdue actions')`
  - `it('counts touchpoints answering a field and those with several answers')`
  - `it('ends the sub-unit query when the tree has a loop')` (Review Focus 5): update two seeded units to be each other's parents. Expect each unit once and no error.
  - `expectIndexScan` tests for the timeline on `touchpoint_person` and `touchpoint`, and for overdue actions on `action`.

  In `useCrmReminders.test.ts`:
  - `it('re-reads overdue actions on focus and on the timer, and stops on unsubscribe')`, with fake timers.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Add indexes the index tests ask for to `schema.ts` (for example `action(owner_id, due_date) WHERE completed_at IS NULL`, `action(organisation_id)` and `touchpoint_person(person_id)`), then run `npm run db:generate`.
- [ ] **Step 4: Run** `npm run test:db && npm test`, then `npm run db:migrate && npm run db:check` after adding the timeline query to `checkCli.ts`. Expected: PASS, with timings under 100 ms.
- [ ] **Step 5: Check in the app.** An organisation's timeline with sub-units on and off, a person's timeline, the overdue count badge and the reminders panel all show seeded activity.
- [ ] **Step 6: Commit:** `feat: read crm activity from postgres`.

### Task 7: Saving touchpoints and actions in one transaction

**Files:**

- Create: `functions/src/db/writes/activity.ts`
- Modify: `functions/src/api/routes/crm.ts`, `functions/src/api/schemas/crm.ts`, `src/services/apiData.service.ts`, `src/utils/crmWrites.ts`, `src/utils/crmWrites.test.ts`
- Test: `functions/test/db/activityWrites.test.ts`

**Interfaces:**

- Consumes: `CrmWriteSet` (`src/utils/crmWrites.ts`), `planTouchpointSave`, `planTouchpointDelete`, `planActionSave` and `planActionDelete`.
- Produces, server: `commitWriteSet(tx, set: CrmWriteSet): Promise<void>`. It upserts touchpoints and replaces their join sets and answers, upserts actions and their people, then deletes the listed ids (actions first). Route: `POST /crm/write-sets`, with access `[['touchpoints', 'view'], ['crm', 'view']]`, the same as today's UI, which has no action-level check. The body is a Zod `CrmWriteSet` with at most 200 records. Everything runs in one transaction, and the route returns `204`.
- Produces, browser: `ApiDataProvider.commitCrmWriteSet(set)` calls the route. The planners stop setting `open` and `completedOnTime` (`withOpenFlag` goes), because the server computes them on read. After a committed write set, `crm.store` calls the new `refreshPeople(ids: string[])` for every person in the set, before and after the change. It re-reads them through `GET /crm/people?ids=`, so their dates update without a reload.

- [ ] **Step 1: Write the failing tests:**
  - `it('saves a touchpoint with its people, staff, projects, tags, answers and actions')`. Read it back through `loadTouchpoints` and `loadActions`, and it equals what was sent.
  - `it('writes nothing when one action points at an unknown person')` (Review Focus 2). The touchpoint is absent afterwards and the response is 409.
  - `it('deletes a touchpoint and its actions')`.
  - `it('keeps an action\'s completion time exactly')` (Review Focus 3).
  - `it('turns blank references into nulls')`.

  In `crmWrites.test.ts`, update the existing expectations so planned actions carry no `open` or `completedOnTime`.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:db && npm test`. Expected: PASS.
- [ ] **Step 5: Check in the app.** Log a touchpoint with two people and an action, edit it, complete the action, then delete the touchpoint. The person's last-touched date and next step update without a reload, because the store refetches the affected people after a save.
- [ ] **Step 6: Commit:** `feat: save touchpoints and actions to postgres in one transaction`.

### Task 8: The Touchpoints and Actions lists

**Files:**

- Create: `functions/src/db/queries/lists.ts`
- Modify: `functions/src/api/routes/crm.ts`, `src/services/crmLists.service.ts`
- Test: `functions/test/db/lists.test.ts`

**Interfaces:**

- Consumes: `TouchpointFilters`, `ActionFilters`, `ListCursor`, `ListPage<T>`, `searchWords` and the `TouchpointsPageInput` and `ActionsPageInput` input types, all unchanged.
- Produces, server:
  - `touchpointsPage(db, input: TouchpointsPageInput): Promise<ListPage<Touchpoint>>`, filtering in SQL on scope (with `subUnits`), types, staff, people, shown projects, `from` and `to`, open actions and `q`. The sort and cursor match `filterTouchpoints`. `total` is always present, and `truncated` is always false.
  - `actionsPage(db, input: ActionsPageInput & { callerStaffId: string }): Promise<ListPage<ActionItem>>`. The sort and grouping match `filterActions`. `mine` uses the caller's own staff id, never a browser-supplied one. `q` matches action text, the touchpoint subject and people's names in SQL, so `nameMatches` is no longer needed.
  - Search terms escape `%`, `_` and `\` and match with `ILIKE ... ESCAPE '\'`.
  - Routes: `POST /crm/lists/touchpoints` and `POST /crm/lists/actions`. They use `POST` because the filters are a JSON body. Access is `[['touchpoints', 'view']]`.
- Produces, browser: `queryTouchpointsPage` and `queryActionsPage` keep their signatures and call the routes. The `nameMatches` field is dropped from `ActionsPageInput` and from its callers.

- [ ] **Step 1: Write the failing tests.** The oracle is the browser's own filter. For a table of filter cases (each filter alone, a few combinations, empty filters and a cursor half-way), `touchpointsPage` concatenated over all pages equals `filterTouchpoints(seedTouchpoints, f)`, and likewise `actionsPage` equals `filterActions(...)` with the seed's `ActionMatchContext`. Name them:
  - `it.each(TOUCHPOINT_CASES)('matches filterTouchpoints for %s')`
  - `it.each(ACTION_CASES)('matches filterActions for %s')`
  - `it('treats % and _ in a search as plain text')` (Review Focus 4), after inserting a touchpoint whose subject contains `50%`.
  - `expectIndexScan` tests for the default Touchpoints page (`touchpoint` by date) and the default Actions page (`action` by owner and due date).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Use Drizzle's `sql` template for any part the query builder can't express, keeping it parameterised.
- [ ] **Step 4: Run** `npm run test:db && npm test`, then `npm run db:check` with both default list queries added. Expected: PASS, under 100 ms.
- [ ] **Step 5: Check in the app.** On the Touchpoints and Actions pages, try every filter chip, search and paging. The results match what the page showed before the switch.
- [ ] **Step 6: Commit:** `feat: serve the touchpoints and actions lists from postgres`.

### Task 9: Insights activity

**Files:**

- Create: `functions/src/db/queries/insights.ts`
- Modify: `functions/src/api/routes/crm.ts`, `src/services/crmInsights.service.ts`
- Test: `functions/test/db/insights.test.ts`

**Interfaces:**

- Consumes: `InsightsActivityInput` and `InsightsActivity` (`src/utils/insightsActivity.ts`, unchanged), and the spike's `fieldBreakdown` query.
- Produces: `insightsActivity(db, input: InsightsActivityInput): Promise<InsightsActivity>`, built from `GROUP BY` queries. `truncated` is always `false`. The route is `POST /crm/insights/activity`, with access `[['crm', 'view']]`. `fetchInsightsActivity` keeps its signature and calls it. `insightsReadMode` and the read-mode comments in `insightsActivity.ts` are deleted, because nothing chooses a read mode any more. `activityFromRecords` stays, as the test oracle.

- [ ] **Step 1: Write the failing tests.** `insightsActivity(db, input)` equals `activityFromRecords(...)` over the seed's records, for:
  - no filters
  - a unit scope with sub-units, and without
  - a people filter
  - a staff filter
  - a period with no touchpoints
  - a field whose answers come from the organisation when the person has none

  Use `it.each(INSIGHTS_CASES)('matches activityFromRecords for %s')`.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:db && npm test`. Expected: PASS.
- [ ] **Step 5: Check in the app.** Each Insights section shows the same figures as before the switch, for "this quarter" and for one organisation.
- [ ] **Step 6: Commit:** `feat: count insights activity in postgres`.

### Task 10: Remove the Firestore CRM machinery

**Files:**

- Delete from `functions/src/`: `handlers.ts`, `recompute.ts`, `jobs.ts`, `lists.ts`, `insights.ts`, `reads.ts`, `writes.ts` and `access.ts` (if only the callables used it)
- Delete from `functions/test/`: `handlers.test.ts`, `recompute.test.ts`, `jobs.test.ts`, `lists.test.ts`, `insights.test.ts` and `smoke.test.ts`, if they test only deleted code
- Modify: `functions/src/index.ts` (keep only `api`)
- Delete from the browser: `src/services/backgroundJobs.service.ts`, `src/utils/backgroundJobs.ts` (and its test), `src/composables/useCrmBackfill.ts`, `src/utils/touchpointQuery.ts`, `src/utils/actionQuery.ts` and `src/utils/queryPlan.ts`. Keep the parts other code still imports: move `matchesTouchpoint`, `matchesAction` and `searchWords` into the filter modules first.
- Modify: `src/utils/crmDerived.ts`. Keep only `derivePersonActivity`, `meetingTypeIds`, `isCompletedOnTime`, `fieldValueKey` and what the tests use as oracles. Delete the trigger helpers, `TRIGGER_OWNED_FIELDS`, `SYNC_FIELD`, `REMOVE` and the `syncAt` and derived-field comments on the types.
- Modify: `src/components/admin/AdminMaintenanceTab.vue` (remove Rebuild), `src/services/firebase.service.ts` (remove the CRM methods `ApiDataProvider` overrides, and `sanitizeRecord`'s CRM uses), `firestore.indexes.json` (remove the CRM indexes and the `expireAt` TTL), `firestore.rules` (deny `organisations`, `people`, `touchpoints`, `actions` and `backgroundJobs`), the wipe list, and `src/types` (drop the derived fields no query returns).
- Delete: `src/views/PostgresSpikeView.vue` and its route.

**Interfaces:**

- Produces: a `functions/src/index.ts` that exports only `api`.

- [ ] **Step 1: Delete and fix imports,** using `npm run typecheck` (in `functions/`) and `npx vue-tsc --noEmit` at the root as the checklist. Expected at the end: no new errors.
- [ ] **Step 2: Run every suite:** `npm test` (root), `npm test` and `npm run test:db` (in `functions/`), and `npm run build` (in `functions/`). Expected: PASS. Then compare the `lib/index.js` size with the spike's: it should be smaller.
- [ ] **Step 3: Check the emulator.** Restart the emulators. The Functions emulator loads a single `api` Function, and the Firestore emulator holds no CRM collections after a Maintenance reseed.
- [ ] **Step 4: Commit:** `refactor: remove the firestore crm triggers, jobs, rebuild and sync`.

### Task 11: Docs and the go-live check for this plan

**Files:**

- Modify: `docs/crm-data-reference.md` (rewrite for Postgres: tables, the queries that replace derived fields, the routes and the access per route), `docs/postgres-data-model.md`, `docs/firestore-data-model.md` (CRM removed; point to the Postgres doc), `README.md` (`functions/.env.local`, `npm run db:migrate`, `db:seed`, `test:db`, `db:check`) and the spec (status "Plan 1 done" with a results line)

- [ ] **Step 1: Write the docs.** Every route in `functions/src/api/routes/` appears in `crm-data-reference.md` with its access rule, and every table in `schema.ts` appears in `postgres-data-model.md`. Check both lists by grepping `pattern:` and `pgTable(` and counting.
- [ ] **Step 2: Run the full check:** `npm run lint` and `npm run build` at the root, then `npm run test:db`, `npm run db:migrate` and `npm run db:check` (in `functions/`). Expected: lint and build pass, apart from the known `ProjectDetailView.vue` errors, and every query takes under 100 ms on Supabase.
- [ ] **Step 3: Walk through the CRM in the app** as Ron Swanson and as a staff member without CRM access. The second is refused with the access-denied page and no data loads.
- [ ] **Step 4: Commit:** `docs: describe the crm on postgres`.
