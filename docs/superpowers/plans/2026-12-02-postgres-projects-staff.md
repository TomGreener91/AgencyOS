# Postgres Plan 2: Projects, Staff and Firestore Removal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every module reads and writes Postgres through the `api` Function, and Firestore is gone from the code, the config and the emulators.

**Architecture:** Plan 1 put the CRM behind `api` (router, any-of access, Zod bodies, Drizzle writes in one transaction, loaders returning the app's own types). This plan does the same for spec steps 4 and 5: projects, quotes, expenses, allocations and timesheets; then staff, rates, leave, hardware, teams, locations, sectors, roles and permissions. The browser keeps its `IDataProvider` interface and its own calculations (utilisation, burn rate, role rates in force), so no screen changes behaviour. Last, `FirebaseDataProvider` and every Firestore file go.

**Tech Stack:** Firebase Functions v2 (`api`), Drizzle ORM + Drizzle Kit, Postgres (Supabase dev, PGlite tests), Zod, Vue 3 + Pinia, Vitest. Firebase Auth and Storage stay.

**Spec:** `docs/superpowers/specs/2026-12-01-postgres-migration-design.md` (steps 4 and 5).

## Global Constraints

- AGENTS.md binds every task: `<template>` → `<script setup lang="ts">` → `<style>`; `logger`, never `console`; JSDoc one-liner on every exported function; RTL-first classes; never fail silently (every failed API call shows a toast or banner); reuse `src/components/shared/ui/`.
- **No behaviour change.** Each screen shows and saves what it does today. Browser-side calculations (`getStaffHistoryForDate`, `calculateProjectBurnRate`, the roles-in-force filter, utilisation) stay in the browser and get their data from the API.
- **Data shapes:** loaders return the existing types in `src/types/index.ts` exactly. `''` for "none" is stored as `null` with `none()` (`functions/src/db/values.ts`) and read back as the type expects (`''` for required `string`, key omitted for optional fields, via `optional()`).
- **Dates and times:** `date` columns are read as `::text`; timestamps use `timestampColumn` / `readTimestamp`. Never compute "today" on the server: the browser sends any date the old code took from `formatDateKey(new Date())`.
- **Access:** every route declares `access`. `'staff'` (new in Task 1) means any signed-in, non-archived staff member and is used only for reference data every page loads. Otherwise the any-of `[PermissionId, action]` pairs mirror the UI gate for that operation. Per-row rules the UI applies today (for example "own leave only") stay in the browser; the API does not add them in this plan.
- **Writes** go through `db.transaction`; Postgres 23503/23505 already map to 409 with a message.
- **List and lookup queries** filtered by an id (`staffId`, `projectId`, `organisationId`) get an `expectIndexScan` test (`functions/test/db/explain.ts`).
- **Commands:** server tests `npm run test:db` (in `functions/`), browser tests `npx vitest run <files>` at the root. PGlite `beforeAll` can time out under load: rerun once.
- **Security:** never print, log or echo `DATABASE_URL` or any `.env*` content. Emulators only; never sign in to live Firebase. Do not edit the `DATABASE_URL` line of `functions/.env.example`.
- **Git:** commit as the repo's configured user; no `Co-authored-by`, no AI attribution; conventional prefixes. Do not push.
- **Docs:** update `docs/postgres-data-model.md` for any schema change in the same commit (AGENTS.md rule).

## Review Focus

1. **A rate change saved after midnight UK time** lands on the browser's local date, not the server's UTC date. Test in Task 3 (`effectiveDate` comes from the body).
2. **Deleting a team, office, region, sector, role or permission set that is still in use** answers 409 with a readable message, changes nothing, and the Admin tab shows a toast. Test in Task 2.
3. **An internal allocation (`projectId: ''`)** is stored with a null project and reads back as `projectId: ''`. Test in Task 7.
4. **An archived staff member signs in** and is refused by the API with the archived message the app shows today. Test in Task 1.
5. **Approving a quote** sets the version to Approved and moves a Lead, Quoting or With Client project to Active in one transaction; an Active or Closed project keeps its status, and a failure writes nothing. Test in Task 6.

---

### Task 1: Signed-in staff access, `/me`, and sign-in through the API

**Files:**

- Modify: `functions/src/api/access.ts`, `functions/src/api/router.ts`, `functions/src/api/index.ts`, `functions/src/db/schema.ts` (+ generated migration)
- Create: `functions/src/api/routes/me.ts`, `functions/src/db/records/staff.ts`
- Modify: `src/stores/auth.store.ts`, `src/services/types.ts`, `src/services/apiData.service.ts`
- Test: `functions/test/db/me.test.ts`, `functions/test/db/api.test.ts`, `src/stores/auth.store.test.ts` (create if missing)

**Interfaces:**

- Produces: `type Access = Array<[PermissionId, PermissionAction]> | 'staff'`. `authorise` refuses archived staff with 403 `'Your staff account has been archived. Please contact an administrator.'` for every route.
- Produces: `loadStaff(db: Db, ids?: string[]): Promise<Staff[]>` (includes `permissionIds`; never `leaveStats`, `leaveRequests` or `leaveAllowances`), `loadPermissions(db: Db): Promise<Permission[]>`, `loadAllowances(db: Db, staffId?: string): Promise<StaffLeaveAllowanceRecord[]>` in `records/staff.ts`.
- Produces: `GET /me` (access `'staff'`) → `{ staff: Staff, permissions: Permission[], leaveAllowances: LeaveAllowance[] }`; `permissions` is every permission set (the app's `canAccess` needs them all).
- Produces: `IDataProvider.getSession(): Promise<{ staff: Staff; permissions: Permission[]; leaveAllowances: LeaveAllowance[] }>`. `getStaffByEmail` and `updateUidMapping` are removed from `IDataProvider` (sign-in mapping is `staff.auth_uid`, written by `authorise`).

- [ ] **Step 1: Failing tests.** In `me.test.ts`: `returns the caller's staff record, every permission set and their allowances`; `refuses an archived staff member with the archived message` (403, exact text above); `refuses an email that is not on the staff list` (403). In `api.test.ts`: `'staff' access lets any staff member through whatever their permissions`. Add `permission.archived` to a schema test: `reads archived on a permission set`.
- [ ] **Step 2: Run** `npm run test:db` — the new cases fail.
- [ ] **Step 3: Implement.** Add `archived boolean not null default false` to `permission` and generate the migration (`npm run db:generate`). Extend `Access` and `authorise` (select `archived`; `'staff'` skips `canAccess`). Add `records/staff.ts` and `routes/me.ts`; join into `index.ts`.
- [ ] **Step 4: Browser.** `auth.store` calls `dataService.getSession()` once instead of `getStaffByEmail` + `getPermissions` + `getStaffAllowances` + the uid writes. A 403 shows the API's message as `authError` and signs out, as today. Remove the dev bootstrap-admin block and `DEV_BOOTSTRAP_ADMIN_EMAIL` (Ron Swanson is seeded; README already documents `npm run db:seed`). Remove `seedEmptyEmulator` from sign-in (Task 8 deletes the function). Store test: `shows the API's refusal message and signs out when /me answers 403`.
- [ ] **Step 5: Run** `npm run test:db` and `npx vitest run src/stores` — pass.
- [ ] **Step 6: Commit** `feat: sign in through the api`.

### Task 2: Teams, locations, sectors, roles and permission sets

**Files:**

- Create: `functions/src/db/records/admin.ts`, `functions/src/db/writes/admin.ts`, `functions/src/api/schemas/admin.ts`, `functions/src/api/routes/admin.ts`, `src/services/api/admin.api.ts`, `src/utils/roles.ts`
- Modify: `src/services/apiData.service.ts`, `src/services/firebase.service.ts` (move `getRoles`' filter out)
- Test: `functions/test/db/admin.test.ts`, `src/utils/roles.test.ts`

**Interfaces:**

- Produces routes, reads access `'staff'`:
  - `GET /admin/teams`, `GET /admin/offices`, `GET /admin/regions`, `GET /admin/sectors`, `GET /admin/roles`, `GET /admin/permissions`.
  - `POST`/`PUT /admin/{teams|offices|regions|sectors|roles|permissions}[/:id]` and `DELETE …/:id`, access `[['admin','manage_teams']]`, `[['admin','manage_locations']]` (offices and regions), `[['admin','manage_sectors']]`, `[['admin','manage_roles']]`, `[['admin','manage_permissions']]`.
- Produces: `rolesInForceOn(roles: StaffRole[], date: string): StaffRole[]` in `src/utils/roles.ts` (today's filter from `firebase.service.ts:1351-1376`, verbatim). `getRoles(date)` = `GET /admin/roles` then `rolesInForceOn` unless `date` is empty or `'all'`.
- Produces: `src/services/api/<module>.api.ts` pattern — plain exported functions over `apiGet`/`apiSend`; `ApiDataProvider` methods delegate to them. Later tasks follow it.
- Role rates: `role.rates` jsonb holds `{ hourlyRate, dailyRate? }`.

- [ ] **Step 1: Failing tests.** `admin.test.ts`: round-trip each record type through PUT then GET; `deleting a team still used by a staff member answers 409 and keeps the team`; the same for an office used by hardware and a sector used by an organisation; `a permission set's access map and archived flag round-trip`; `a staff member without admin manage_teams gets 403 on PUT /admin/teams/:id`. `roles.test.ts`: `keeps the latest role per name and band in force on the date` and `drops archived roles`.
- [ ] **Step 2: Run** — fail.
- [ ] **Step 3: Implement** records, writes, schemas, routes, `admin.api.ts` and the `ApiDataProvider` overrides for every team, office, region, sector, role and permission method. Deletes match today: the same hard-delete or archive each Firestore method does now (read `firebase.service.ts` per method). The Admin tabs must already toast on a rejected promise; if one does not, add the toast.
- [ ] **Step 4: Run** `npm run test:db` and `npx vitest run src/utils/roles.test.ts` — pass.
- [ ] **Step 5: Commit** `feat: serve teams, locations, sectors, roles and permission sets from postgres`.

### Task 3: Staff, rates, allowances and the avatar

**Files:**

- Modify: `functions/src/db/records/staff.ts`
- Create: `functions/src/db/writes/staff.ts`, `functions/src/api/schemas/staff.ts`, `functions/src/api/routes/staff.ts`, `src/services/api/staff.api.ts`
- Modify: `src/services/apiData.service.ts`, `src/services/types.ts`, `src/components/admin/AdminStaffTab.vue`, `src/composables/useMyData.ts`
- Test: `functions/test/db/staff.test.ts`

**Interfaces:**

- Produces routes:
  - `GET /staff` (`'staff'`).
  - `GET /staff/rates?staffId=` (`'staff'`), returns `StaffHistory[]`; all staff when `staffId` is absent.
  - `GET /staff/allowances?staffId=` (`'staff'`).
  - `POST /staff` and `PUT /staff/:id`, body `{ staff: Staff, config: StaffFinancialConfig, effectiveDate: string }`, access `[['admin','manage_staff']]`.
  - `PUT /staff/:id/allowances/:year`, access `[['leave','manage_allowances'], ['admin','manage_staff']]`.
  - `PUT /staff/:id/avatar`, body `{ avatarUrl: string }`, access `[['my_data','edit_avatar'], ['admin','manage_staff']]`; a caller with only `edit_avatar` may change only their own (`caller.staffId === id`, else 403).
  - `DELETE /staff/:id` archives (`archived = true`), access `[['admin','manage_staff']]`.
- `IDataProvider` changes: `addStaff`/`updateStaff` gain the browser's `effectiveDate` (pass `formatDateKey(new Date())` from the caller, which is what the old code used). `updateStaffProfile(staffId, updates)` becomes `updateStaffAvatar(staffId: string, avatarUrl: string)`. `getStaffHistory(staffId | 'all')`, `getStaffConfigForDate` and `getStaffAllowances(staffId?)` keep their signatures.
- Rate rows are full rows. On save, the server compares `config` with the rate in force on `effectiveDate` (all three fields); if any differs, it upserts the `staff_rate` row for `(staffId, effectiveDate)` with all three values; on create it inserts one row at `staff.startDate`. `getStaffHistoryForDate` gives the same answer for full rows as for the old deltas. The same transaction replaces `staff_permission` from `staff.permissionIds` and upserts `staff.leaveAllowances`.
- Uploads stay in Firebase Storage: `uploadProfilePicture` uploads, then calls `PUT /staff/:id/avatar`.

- [ ] **Step 1: Failing tests.** `staff.test.ts`:
  - `creates a staff member with permissions, allowances and a starting rate`.
  - `an update with an unchanged config writes no rate row`.
  - `an update with a new hourly rate writes one full row on the sent effectiveDate` (send `effectiveDate: '2026-03-30'`; assert that row exists with all three values).
  - `a second change on the same date updates that row`.
  - `editing only my own avatar is allowed; another staff member's is 403`.
  - `archiving sets archived and keeps the row`.
  - `lineManagerId '' and endDate '' store null`.
  - `expectIndexScan` on rates by staff and allowances by staff.
- [ ] **Step 2: Run** — fail.
- [ ] **Step 3: Implement** server and browser (`staff.api.ts`, provider overrides, the `effectiveDate` argument at each `addStaff`/`updateStaff` call site, `AdminStaffTab` no longer calls `updateUidMapping`, `useMyData` uses `updateStaffAvatar`).
- [ ] **Step 4: Run** `npm run test:db`, then `npx vitest run src/components/admin src/composables` — pass.
- [ ] **Step 5: Commit** `feat: serve staff, rates and allowances from postgres`.

### Task 4: Leave requests and hardware

**Files:**

- Create: `functions/src/db/records/people-ops.ts`, `functions/src/db/writes/people-ops.ts`, `functions/src/api/schemas/people-ops.ts`, `functions/src/api/routes/people-ops.ts`, `src/services/api/leave.api.ts`, `src/services/api/hardware.api.ts`
- Modify: `src/services/apiData.service.ts`, `src/types/index.ts` (drop `Staff.leaveStats` and `Staff.leaveRequests` if nothing reads them; grep first)
- Test: `functions/test/db/peopleOps.test.ts`

**Interfaces:**

- Leave:
  - `GET /leave/requests?staffId=`, access the any-of all nine `leave` actions.
  - `POST /leave/requests` and `PUT /leave/requests/:id`, access `[['leave','request_own'], ['leave','edit_own'], ['leave','approve_reports'], ['leave','approve_everyone']]`.
  - `DELETE /leave/requests/:id`, same access.
  - The leave-stats copy on staff (`updateStaffLeaveStats`) is not replicated.
- Hardware:
  - `GET /hardware?staffId=`, access `[['hardware','view']]`, plus `[['my_data','view']]` for `staffId === caller.staffId` only.
  - `POST`/`PUT /hardware[/:id]` and `DELETE /hardware/:id`, access `[['hardware','manage_inventory'], ['hardware','allocate'], ['hardware','checkout'], ['hardware','checkin']]`.
  - `HardwareItem.assignedUserId` ↔ `hardware.assigned_to`. `serialNumber` `''` ↔ null. `DELETE` matches today's Firestore behaviour (archive or delete; read the method).

- [ ] **Step 1: Failing tests:**
  - leave round-trip
  - `a leave request for an unknown staff member answers 409`
  - `deleting a leave request removes only that request`
  - hardware round-trip with check-out and check-in
  - `My Data can list only the caller's own hardware`
  - `expectIndexScan` on leave by staff and hardware by assignee
- [ ] **Step 2: Run** — fail.
- [ ] **Step 3: Implement** server and browser.
- [ ] **Step 4: Run** `npm run test:db` and `npx vitest run src/composables` — pass.
- [ ] **Step 5: Commit** `feat: serve leave and hardware from postgres`.

### Task 5: Projects and expenses

**Files:**

- Modify: `functions/src/db/records/crm.ts` (rename `loadCrmProjects` → `loadProjects`, add `organisationId` filter), `functions/src/api/routes/crm.ts`
- Create: `functions/src/db/writes/projects.ts`, `functions/src/api/schemas/projects.ts`, `functions/src/api/routes/projects.ts`, `src/services/api/projects.api.ts`
- Modify: `src/services/apiData.service.ts`
- Delete: `src/services/crmWriteOps.ts`, `src/services/crmWriteOps.test.ts`
- Test: `functions/test/db/projects.test.ts`

**Interfaces:**

- Consumes: `saveProjectRelationship(tx, project)` from `functions/src/db/writes/crm.ts`.
- Produces routes:
  - `GET /projects?organisationId=` and `GET /projects/:id`, access `[['projects','view'], ['crm','view'], ['resources','view'], ['dashboard','view']]`. Read the router and nav to confirm which modules list projects today, and include each.
  - `POST /projects` and `PUT /projects/:id`, access `[['projects','create_project'], ['projects','edit_project']]`. They write delivery columns only. On `POST`, when the body carries relationship fields (`personIds`, `involvedAt`, `strategicValue`, `leadStaffId`, `tagIds`, `fields`), the same transaction calls `saveProjectRelationship`.
  - `PUT /projects/:id/status`, body `{ status }`, same access.
  - `GET /projects/:id/expenses`, access `[['projects','view_financials'], ['projects','view']]`.
  - `POST /projects/:id/expenses` and `DELETE /projects/:id/expenses/:expenseId`, access `[['projects','edit_project'], ['projects','view_financials']]`.
- `GET /crm/projects` keeps its route and access, served by `loadProjects`. `influenced` and `approvedRevenue` are computed on read and never accepted on writes.
- `calculateProjectBurnRate` moves into `ApiDataProvider` unchanged (it composes `getProjectById`, `getAllocationsByProject` and `getStaffHistory`).

- [ ] **Step 1: Failing tests:**
  - `creates a project and reads it back with computed influenced and approvedRevenue`.
  - `a project created with personIds and tags stores them`.
  - `PUT /projects/:id leaves the relationship fields alone`.
  - `startDate '' and dueDate '' store null and read back as ''`.
  - `GET /projects?organisationId= returns only that organisation's projects`, with `expectIndexScan`.
  - `a CRM relationship save on a project created here succeeds`. This was a 404 in plan 1.
  - expenses round-trip.
  - `a staff member with only crm view gets 403 on PUT /projects/:id`.
- [ ] **Step 2: Run** — fail.
- [ ] **Step 3: Implement** server and browser. Remove `getCrmProjects`' separate path in the browser only if `getProjects` now returns the same records; otherwise leave it.
- [ ] **Step 4: Run** `npm run test:db` and `npx vitest run src/composables src/stores` — pass.
- [ ] **Step 5: Commit** `feat: serve projects and expenses from postgres`.

### Task 6: Quotes and quote templates

**Files:**

- Create: `functions/src/db/records/quotes.ts`, `functions/src/db/writes/quotes.ts`, `functions/src/api/schemas/quotes.ts`, `functions/src/api/routes/quotes.ts`, `src/services/api/quotes.api.ts`
- Modify: `functions/src/db/records/crm.ts` (reuse the quote row mapping from `approvedQuotesQuery` and do not duplicate it), `src/services/apiData.service.ts`
- Test: `functions/test/db/quotes.test.ts`

**Interfaces:**

- Produces routes, all reading with access `[['projects','view']]`:
  - `GET /quotes?projectId=` (all when absent).
  - `GET /quotes/:id`.
  - `POST /quotes` and `PUT /quotes/:id`, access `[['projects','create_quote'], ['projects','approve_quote']]`. `POST` upserts the `quote_group` (`id = quoteGroupId`, `projectId`) and inserts the version. `content` holds `{ sections, items, percentageItems, expenses, config }`.
  - `POST /quotes/:id/approve`, access `[['projects','approve_quote']]`. In one transaction it sets the version to `Approved` and sets the project to `Active` when its status is `Lead`, `Quoting` or `With Client`.
  - `GET /quote-templates`.
- `IDataProvider.approveQuoteAndActivateProject(quote, project)` keeps its signature and calls the approve route.

- [ ] **Step 1: Failing tests:**
  - `a quote's sections, items, percentage items, expenses and config round-trip exactly`.
  - `a second version in the same group reads back under the same quoteGroupId`.
  - `approving moves a Quoting project to Active`.
  - `approving keeps a Closed project Closed`.
  - `approving an unknown quote answers 404 and changes nothing`.
  - `the same version number twice in a group answers 409`.
  - `expectIndexScan` on quotes by project.
  - The project's `approvedRevenue` reflects the approval. Read it through `GET /projects/:id`.
- [ ] **Step 2: Run** — fail.
- [ ] **Step 3: Implement** server and browser.
- [ ] **Step 4: Run** `npm run test:db` — pass.
- [ ] **Step 5: Commit** `feat: serve quotes from postgres`.

### Task 7: Allocations and timesheets

**Files:**

- Create: `functions/src/db/records/delivery.ts`, `functions/src/db/writes/delivery.ts`, `functions/src/api/schemas/delivery.ts`, `functions/src/api/routes/delivery.ts`, `src/services/api/delivery.api.ts`
- Modify: `src/services/apiData.service.ts`
- Test: `functions/test/db/delivery.test.ts`

**Interfaces:**

- Produces routes, all reading with access `'staff'` (the dashboard, resourcing, projects and My Data all read them):
  - `GET /allocations?projectId=&staffId=`.
  - `POST /allocations`, `PUT /allocations/:id` and `DELETE /allocations/:id`, access `[['resources','manage_allocations']]`.
  - `GET /timesheets`.
- `projectId: ''` is stored as null and read back as `''`. `status` and `billableType` are checked against `AllocationStatus` and `BillableType`.

- [ ] **Step 1: Failing tests:**
  - an allocation round-trip.
  - `an internal allocation with projectId '' stores null and reads back ''`.
  - `filters by project and by staff`, with `expectIndexScan` on both. Add a `(project_id)` index if the plan reads by project and none exists, with a migration.
  - `a staff member without manage_allocations gets 403 on POST`.
  - timesheets list.
- [ ] **Step 2: Run** — fail.
- [ ] **Step 3: Implement** server and browser.
- [ ] **Step 4: Run** `npm run test:db` — pass.
- [ ] **Step 5: Commit** `feat: serve allocations and timesheets from postgres`.

### Task 8: Sample data through the API only

**Files:**

- Modify: `functions/src/api/routes/dev.ts`, `functions/src/db/seed.ts`, `src/services/devSeed.service.ts` (+ test), the DevOverlay reseed caller, `src/services/types.ts`
- Test: `functions/test/db/seed.test.ts`, `src/services/devSeed.service.test.ts`

**Interfaces:**

- `POST /dev/seed` (emulator only, access `[['admin','view']]`) wipes and reseeds every table. It is the only reseed path.
- `seedSampleData()` takes no options and calls it.
- `seedDatabase`, `wipeDatabase` and `seedEmptyEmulator` are removed from `IDataProvider` and the browser.

- [ ] **Step 1: Failing tests:**
  - `seedSampleData calls POST /dev/seed and nothing else`.
  - The seed test asserts every table has its rows after a reseed over existing data.
- [ ] **Step 2: Run** — fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:db` and `npx vitest run src/services` — pass.
- [ ] **Step 5: Commit** `refactor: seed sample data through the api only`.

### Task 9: Remove Firestore

**Files:**

- Delete: `src/services/firebase.service.ts`, `firestore.rules`, `firestore.indexes.json`, and every Firestore-only helper and test that greps up.
- Modify:
  - `src/services/apiData.service.ts`: `ApiDataProvider implements IDataProvider` directly.
  - `src/lib/firebase.ts`: Auth and Storage only. Remove the Firestore init, the persistent cache, its clear-on-sign-out and its `__agencyosFirestoreInitialized` flag.
  - `firebase.json`: remove the `firestore` block and the emulator.
  - `functions/src/admin.ts` and `functions/src/config.ts`: remove the Firestore handle and `CRM_DATABASE_ID`.
  - `functions/.env.example`: remove the `CRM_DATABASE_ID` lines only.
  - `src/utils/crmWrites.ts`: drop the `fieldAnswerIds` spread at line 68 and its test assertion. Keep `fieldAnswerIds`, which is an oracle.
  - Any `package.json` script or README line that starts the Firestore emulator.
- Test: the existing suites.

- [ ] **Step 1: Prove nothing needs Firestore.** `git grep -n "firebase/firestore\|getFirestore\|onSnapshot\|collectionGroup\|firestore" -- src functions/src firebase.json package.json` lists only what this task deletes.
- [ ] **Step 2: Delete and edit** as listed. Remove stored-only project fields from the browser types only if nothing reads them (`syncAt`).
- [ ] **Step 3: Run** `npm run test:db`, `npx vitest run`, `npm run lint:types` at the root (expect only the 8 known `ProjectDetailView.vue` errors, or fewer), and `npx vite build`. All must pass.
- [ ] **Step 4: Re-run the Step 1 grep.** Expect no matches outside docs.
- [ ] **Step 5: Commit** `refactor: remove firestore`.

### Task 10: Docs and the whole-system check

**Files:**

- Modify:
  - `docs/postgres-data-model.md`: every table, its owner route and its access.
  - `docs/crm-data-reference.md`: CRM only; link the new API doc.
  - `README.md`: the emulators are Auth, Functions and Storage; setup is `db:migrate` plus `db:seed`.
  - `AGENTS.md`: replace the `docs/firestore-data-model.md` bullet with one for `docs/postgres-data-model.md`, using the same update rule.
  - The spec status line: "Plan 2 done", plus results.
- Create: `docs/api-reference.md`, with every non-CRM route, its method, body and access.
- Delete: `docs/firestore-data-model.md`.

- [ ] **Step 1: Write the docs.** Every `pattern:` under `functions/src/api/routes/` appears in `api-reference.md` or `crm-data-reference.md`. Every `pgTable(` appears in `postgres-data-model.md`. Grep and count both.
- [ ] **Step 2: Run the full checks:**
  - `npm run test:db`, `npm run db:migrate` and `npm run db:check` in `functions/`.
  - `npx vitest run`, `npm run lint:types` and `npx vite build` at the root.
- [ ] **Step 3: Walk through every module** with the emulators (Auth, Functions, Storage) and the dev server. The Firestore emulator must not be running. Check each module as Ron Swanson (admin) and as `st_11` (Projects only):
  - **Dashboard:** it loads.
  - **Projects:** create, edit and change status; add an expense; build a quote, version it and approve it, and check the project goes Active.
  - **CRM:** link a person and a lead on a project created in this session.
  - **Resourcing:** add, move and delete an allocation, including an internal one.
  - **Leave:** request, approve and delete.
  - **Hardware:** add, check out and check in.
  - **My Data:** change the avatar.
  - **Admin:** add a team, office, region, sector, role and permission set. Delete a team that is still in use and expect a toast. Add a staff member, change their rate and their permission set, then sign in as them and confirm the new access applies.
  - **Access:** `st_11` is refused CRM, Leave approval and Admin, and sees no error toasts on Projects.
- [ ] **Step 4: Commit** `docs: describe the whole app on postgres`.
