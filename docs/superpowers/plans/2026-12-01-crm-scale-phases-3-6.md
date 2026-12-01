# CRM scale, phases 3–6 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop loading touchpoints, actions and level history whole. Every screen fetches only what it shows: paged direct queries, `count()`, list callables, and a counting Insights callable. Finish by removing the activity arrays and the 60-second reload.

**Architecture:** This plan builds on phases 1–2: trigger-owned derived fields, `syncAt`, delta-synced reference data, and the `functions/` package.

- A new `crmActivity` store holds the session's activity cache.
- Thin services run Firestore queries and callables.
- Pure helpers in `src/utils/` plan queries and match filters, so the browser and the Functions share one definition.
- The phase 1 digests are removed in favour of `count()`.
- The activity arrays stay in `crm.store` until Task 20, so the app keeps working between phases.

**Tech Stack:** Vue 3, Pinia, TypeScript (strict), Vitest 5, Firebase JS SDK 12, `firebase-functions` 7 and `firebase-admin` 14 on Node 24, and the firebase-tools 15 emulators.

**Spec:** `docs/superpowers/specs/2026-11-30-crm-data-at-scale-design.md` (revised 2026-12-01: Insights counts, no digests)

## Global Constraints

**Commits and the user's files**

- Commit as the repo's configured git user. Don't add `Co-authored-by` lines, AI attribution or session links.
- Use conventional prefixes, a lowercase subject, and body lines under 100 characters.
- Prefer new commits to amends.
- Never stage or edit the user's work in progress, `src/components/crm/actions/ActionListItem.vue` and `src/views/ProjectDetailView.vue`, unless the controller confirms the user has committed them.
- Task 14 needs `ActionListItem.vue`. If it's still uncommitted when Task 14 starts, report BLOCKED.
- Always `git add` explicit paths.

**Data reference doc**

- Keep `docs/crm-data-reference.md` current.
- A task that adds or changes a collection, stored field, field owner, index, query path, Function, job or cache updates that file in the same commit.

**Environment**

- Emulators only. Never print `.env` values.
- Tests: `npm test`, plus `npm run test:functions` on `firebase.test.json`'s ports. The latter is safe while the dev emulators run.
- Functions must pass `npm --prefix functions run typecheck`.
- `npm run lint:types` is allowed only the user's 8 known `ProjectDetailView.vue` errors.
- Implementers never run `npm run dev`.

**AGENTS.md rules**

- Use `logger`, never `console`, in `src/`; Functions use the `firebase-functions` logger.
- Give every export a 1-line JSDoc.
- Prefer `ref()` over `reactive()`.
- SFC block order is template, then script, then style.
- Use shared UI primitives only.
- Use RTL logical properties.
- Keep domain stores per collection; never build a mega-store.

**Activity arrays.** `engagements`, `actions` and `levelHistory`, their lookups, and `refresh()`'s 60-second reload stay in `crm.store` until Task 20. Earlier tasks move consumers off them but don't remove them.

**Field ownership.** The client never writes trigger-owned fields. The client sets these:

- `action.open` and `action.completedOnTime`
- `engagement.answeredFieldIds` and `engagement.multiValuedFieldIds`
- `levelHistory.direction`
- `syncAt` on reference writes

**Firestore query rules**

- Firestore allows one `array-contains` or `array-contains-any` per query.
- Every new query or `count()` gets a matching entry in `firestore.indexes.json`. The emulator doesn't enforce indexes.

**Clarity.** The user maintains this code alone.

- Prefer small, single-purpose functions whose names say what they do over clever abstractions.
- Every module opens with a 2–3 line comment saying what it's for and how it fits the data design.
- Name things after the domain (`personTimeline`, `countOverdueActions`), not the mechanism.
- Keep the query planning and filter matching in pure, tested helpers, so the Firestore code stays thin.

**Cost guardrails**

- No query without a limit, a cap, or a `count()`.
- Every callable logs one structured line per call: `logger.info('[crm] <fn>', { reads, ms, truncated })`. This makes real costs visible in the Functions logs.
- Prefer a `count()` to reading documents whenever only a number is shown.

**Activity cache (spec §9)**

- Entries live in memory for the session and expire after 5 minutes.
- They're cleared when this browser saves.
- Person and organisation entries also expire when that subject's `syncAt` version changes.

## Review Focus

1. **Missing indexes for the new queries and counts.** The emulator accepts any query, so a missing index fails only on the live project. Expected: every query added in Tasks 3, 8, 9, 12, 14 and 18 has an index entry. Task 21 lists them against `firestore.indexes.json`.
2. **Saving a touchpoint whose actions were never loaded.** Expected: the planner reads that touchpoint's actions by query, and deletes only the actions removed from the drafts (Task 7 test `edit deletes only the dropped drafts of this touchpoint`).
3. **A cursor page after a save or delete on it.** Expected: no duplicated or missing rows. A save clears that subject's cache, and the page reloads from its start cursor (Task 4 test `noteWriteSet drops the subject's pages`).
4. **Callers without permission.** Expected: an unauthenticated caller, or a staff member without the page's access, gets `permission-denied` from `queryTouchpoints`, `queryActions` and `crmInsights` (Tasks 12 and 18 tests).
5. **Insights numbers drift from today's.** Expected: on the same seeded data, `crmInsights` returns the same figures as today's browser functions, with no filter, with a unit scope, and with a people filter (Task 18 parity tests).

---

## Phase 3 — Direct queries

### Task 1: Activity cache

**Files:** Create `src/utils/activityCache.ts` and `src/utils/activityCache.test.ts`.

**Interfaces**

Produces:

- `ACTIVITY_CACHE_TTL_MS = 300_000`
- `createActivityCache<T>(opts?: { ttlMs?: number; now?: () => number }): { get(key: string, version?: string | number): T | undefined; set(key: string, value: T, version?: string | number): void; delete(key: string): void; deleteWhere(match: (key: string) => boolean): void; clear(): void }`

**Steps**

- [ ] **Step 1:** Write failing tests:
  - a hit within the TTL with the same version
  - a miss once the version differs
  - a miss after the TTL, using an injected `now`
  - `deleteWhere` removes only matching keys
  - `clear` empties the cache
- [ ] **Step 2:** Run `npx vitest run src/utils/activityCache.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it with a `Map`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add the session activity cache`.

### Task 2: Cursor paging in `AppPagination`

**Files**

- Modify `src/utils/pagination.ts` and `src/components/shared/ui/AppPagination.vue`.
- Test in `src/utils/pagination.test.ts`.
- Modify `docs/ui-components.md`.

**Interfaces**

Produces:

- `type CursorPage<T> = { items: T[]; from: number; to: number; total?: number; hasPrev: boolean; hasNext: boolean }`
- `cursorRangeLabel(page: CursorPage<unknown>, noun?: string): string`, which gives "Showing 26–50 of 312 touchpoints", or "Showing 26–50" when there's no total.
- `AppPagination` accepts either the existing `page` prop or a new `cursor` prop. In cursor mode it shows the label plus Previous and Next buttons only, and emits `prev` and `next`.

**Steps**

- [ ] **Step 1:** Write failing `cursorRangeLabel` tests: with a total, without one, and with an empty page (an empty string).
- [ ] **Step 2:** Run the focused test. Expected: FAIL.
- [ ] **Step 3:** Implement the helper and the component mode. Numbered mode stays unchanged.
- [ ] **Step 4:** Run `npm test` and `npm run lint:types`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add cursor mode to AppPagination`.

### Task 3: Activity query service

**Files**

- Create `src/services/crmActivity.service.ts`.
- Modify `firestore.indexes.json` and `docs/crm-data-reference.md`.

**Interfaces**

Produces:

- `type TimelineSubject = { kind: 'person'; id: string } | { kind: 'unit'; id: string; includeSubUnits: boolean }`
- `type TimelineCursor = { date: string; id: string }`
- `fetchTimelinePage(subject: TimelineSubject, opts: { pageSize: number; after?: TimelineCursor }): Promise<{ items: Engagement[]; next?: TimelineCursor }>`
  - A person queries `stakeholderIds array-contains`.
  - A unit queries `scopeIds array-contains`, or `unitIds` when sub-units are off.
  - Results are ordered by `date desc`, then document id desc, with `startAfter(after.date, after.id)` and `limit`.
  - It fetches `pageSize + 1` rows to know whether there's a next page.
- `countTimeline(subject: TimelineSubject, range?: { from: string; to: string }): Promise<number>`
- `fetchTouchpoint(id: string): Promise<Engagement | undefined>`
- `fetchAction(id: string): Promise<ActionItem | undefined>`
- `fetchActionsForTouchpoints(ids: readonly string[]): Promise<ActionItem[]>`, using `touchpointId in`, in chunks of 30.
- `countOpenOverdueActions(scope: { unitId: string; includeSubUnits: boolean }, today: string): Promise<number>`
- `listenOwnOverdueActions(staffId: string, today: string, onChange: (actions: ActionItem[]) => void, onError: (err: unknown) => void): Unsubscribe`, filtering on `ownerId ==`, `open == true` and `dueDate < today`.

Indexes:

- engagements: `scopeIds` CONTAINS + `date` DESC, and `scopeIds` CONTAINS + `date` ASC (for counts)
- engagements: `unitIds` CONTAINS + `date` ASC
- actions: `ownerId` + `open` + `dueDate`
- actions: `scopeIds` CONTAINS + `open` + `dueDate`, and `unitIds` CONTAINS + `open` + `dueDate`
- The existing `stakeholderIds` CONTAINS + `date` DESC index serves person timelines.

**Steps**

- [ ] **Step 1:** Implement the service. It's a thin adapter, so there are no unit tests; Task 21 verifies it end to end. Records are returned with their document id.
- [ ] **Step 2:** Add the indexes and a "Direct activity queries" section to the data doc.
- [ ] **Step 3:** Run `npm run lint:types` and `npm test`. Expected: clean.
- [ ] **Step 4:** Commit: `feat: add direct activity queries`.

### Task 4: `crmActivity` store and timelines

**Files**

- Create `src/stores/crmActivity.store.ts`, `src/composables/useTimeline.ts` and `src/utils/cursorStack.ts`.
- Test in `src/utils/cursorStack.test.ts` and `src/stores/crmActivity.store.test.ts` (with Pinia's `createPinia`, and the service mocked through `vi.mock`).

**Interfaces**

Produces:

- `createCursorStack<C>()`, returning `{ current(): C | undefined; push(c: C): void; pop(): C | undefined; reset(): void; depth(): number }`.
- `useCrmActivityStore`. The cache keys are `timeline:<kind>:<id>:<subUnits>:<pageIndex>` and `count:…`. Its members:
  - `timelinePage(subject, pageIndex, after?, version?)`
  - `timelineTotal(subject, version?)`
  - `touchpoint(id)`, which returns the cached copy or `fetchTouchpoint`
  - `actionsFor(touchpointIds)`, which batches uncached ids
  - `noteWriteSet(set: CrmWriteSet)`, which patches cached touchpoints and actions, deletes removed ones, and drops the pages and counts of every person and unit the set touches
  - `clear()`
- `useTimeline(subject: Ref<TimelineSubject | undefined>, opts: { pageSize: number })`, returning `{ page: Ref<CursorPage<Engagement>>; loading: Ref<boolean>; error: Ref<string | null>; next(): Promise<void>; prev(): Promise<void>; reload(): Promise<void> }`.
  - The version is the person's `syncAt`. For a unit it's the newest `syncAt` across the unit, its sub-units and their people, all read from `crm.store`.
  - Errors show the toast "Unable to load touchpoints.".

**Steps**

- [ ] **Step 1:** Write failing tests:
  - the cursor stack's push, pop and reset
  - store tests named:
    - `serves a page from cache with the same version`
    - `refetches when the version changes`
    - `noteWriteSet drops the subject's pages`
    - `actionsFor fetches only uncached ids`
- [ ] **Step 2:** Run the focused tests. Expected: FAIL.
- [ ] **Step 3:** Implement the store and composable.
- [ ] **Step 4:** Run `npm test` and `npm run lint:types`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add the crm activity store and timelines`.

### Task 5: Person and organisation timelines from queries

**Files**

- Modify `src/components/crm/touchpoints/TouchpointTimeline.vue`, `src/views/crm/StakeholderDetailView.vue` and `src/views/crm/OrganisationDetailView.vue`.
- Modify `docs/crm-data-reference.md`.

**Interfaces**

- `TouchpointTimeline` takes `subject: TimelineSubject`, which it pages through `useTimeline` in cursor mode.
- It keeps its existing `engagements` prop as an optional fallback for any other caller until Task 13. Grep for callers.
- The person page passes `{ kind: 'person', id }`.
- The organisation page passes `{ kind: 'unit', id, includeSubUnits }`, driven by its existing toggle. That uses `scopeIds`, which is spec behaviour change 1.
- The pages' `personTouchpoints` and `unitTouchpoints` computeds go.

**Steps**

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test` and `npm run lint:types`.
- [ ] **Step 3:** Commit: `feat: page person and organisation timelines from the server`.

### Task 6: Touchpoint view, edit and actions through the activity store

**Files:** Modify `src/components/crm/actions/TouchpointActions.vue`, `src/components/crm/touchpoints/TouchpointViewModal.vue`, `src/components/crm/touchpoints/TouchpointLogModal.vue`, `src/composables/useTouchpointView.ts`, `src/composables/useTouchpointForm.ts` and `src/composables/useActionForm.ts`.

**Interfaces**

- These read touchpoints and actions through `useCrmActivityStore` (`touchpoint(id)` and `actionsFor(ids)`), never `engagementLookup`, `actionLookup` or `actionsByTouchpoint`.
- While loading, they show the existing loading state.
- A missing record shows the existing "not found" or closed state.
- `TouchpointActions` asks for the actions of every touchpoint on the current timeline page in one `actionsFor` call.

**Steps**

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test` and `npm run lint:types`.
- [ ] **Step 3:** Commit: `feat: open touchpoints and actions through the activity store`.

### Task 7: Saves without full activity arrays

**Files**

- Modify `src/utils/crmWrites.ts`, `src/services/crm.service.ts`, `src/stores/crm.store.ts` and `src/utils/crmWrites.test.ts`.
- Modify `docs/crm-data-reference.md`.

**Interfaces**

`CrmContext` drops `engagements` and `actions`. The planners take only what they need:

- `planTouchpointSave({ prev?, next, existingActions, actionDrafts?, changedBy, now, newId })`
- `planTouchpointDelete({ prev, existingActions })`
- `planActionSave({ prev?, next, now })`
- `planActionDelete({ prev })`

The services load what the planners need:

- `prev` comes from `useCrmActivityStore().touchpoint(id)`, or `fetchAction`.
- `existingActions` comes from `actionsFor([touchpointId])`.

Removals:

- `refreshActivity` goes.
- `CrmWriteSet.stakeholders` goes. People's activity fields arrive from the trigger through the delta listener (spec behaviour change 4).
- `deriveStakeholderActivity` stays only if something else still uses it; otherwise it's deleted.

`crm.store` calls `useCrmActivityStore().noteWriteSet(set)` after each commit. It still patches the activity arrays until Task 20.

**Steps**

- [ ] **Step 1:** Update the tests first, so they fail:
  - `edit deletes only the dropped drafts of this touchpoint`
  - `re-links existing actions when people change`
  - `delete removes the touchpoint and its existing actions`
  - `action save keeps open in step with completedAt`
  - no test or planner refers to `stakeholders` in the write set
- [ ] **Step 2:** Run `npx vitest run src/utils/crmWrites.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test` and `npm run lint:types`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: save touchpoints and actions without loading all activity`.

### Task 8: Roll-ups and the organisations list without activity arrays

**Files**

- Modify `src/utils/orgRollups.ts`, `src/utils/orgRollups.test.ts`, `src/composables/useOrganisationDetail.ts` and `src/composables/useCrmRollupData.ts`.
- Modify `docs/crm-data-reference.md`.

**Interfaces**

`computeOrgRollup(unitId, data, opts)` changes as follows:

- It no longer reads `data.engagements` or `data.actions`.
- `lastTouchedAt` is the newest of `client.lastTouchpointAt` across the subtree and the people's `lastTouchpointAt`.
- `touchpointsInPeriod` and `overdueNextSteps` come from a new `opts.activity?: { touchpointsInPeriod: number; overdueNextSteps: number }`. They default to 0.
- `RollupData.engagements` and `RollupData.actions` become optional until Task 20. Insights still passes them.

Other changes:

- `countsByUnit` takes `lastTouchedAt` from units' `lastTouchpointAt` and people. Its engagement loop goes.
- `useOrganisationDetail` fetches the two counts through the activity store: `countTimeline(subject, period)` and `countOpenOverdueActions`. It uses cached counts, and shows them once loaded.

**Steps**

- [ ] **Step 1:** Update the tests first:
  - `lastTouchedAt comes from stored unit and people fields`
  - `activity counts pass through from opts`
  - `countsByUnit ignores engagements`
- [ ] **Step 2:** Run the focused test. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test` and `npm run lint:types`.
- [ ] **Step 5:** Commit: `feat: count organisation activity on the server`.

### Task 9: Reminders from a live query

**Files:** Modify `src/composables/useCrmReminders.ts`.

**Interfaces**

- `useCrmReminders` subscribes with `listenOwnOverdueActions(staffId, todayKey)` while enabled.
- It resubscribes when the date changes.
- It unsubscribes on unmount and on sign-out, using `onBeforeSignOut`.
- It passes the actions it receives to `myReminders`, whose signature doesn't change.
- It no longer reads `crmStore.actions`.

**Steps**

- [ ] **Step 1:** Implement. The existing `myReminders` tests still cover the logic.
- [ ] **Step 2:** Run `npm test` and `npm run lint:types`.
- [ ] **Step 3:** Commit: `feat: drive reminders from a live overdue-actions query`.

---

## Phase 4 — List callables

### Task 10: Shared list predicates and query plans

**Files**

- Create `src/utils/touchpointQuery.ts`, `src/utils/actionQuery.ts` and their tests.
- Modify `src/utils/touchpointFilters.ts` and `src/utils/actionFilters.ts`.

**Interfaces**

- `matchesTouchpoint(e: Engagement, f: Partial<TouchpointFilters>): boolean`
  - Scope uses `scopeIds`, or `unitIds` when sub-units are off.
  - "Open actions" uses `hasOpenActions`.
  - The other filters keep today's predicate.
- `planTouchpointQuery(f: Partial<TouchpointFilters>, driver?: DriverKind): { where: QueryClause[]; orderBy: OrderClause[]; residual: (e: Engagement) => boolean; exact: boolean; candidates: DriverKind[] }`
  - `DriverKind` is `'scope' | 'people' | 'staff'`.
  - The plan puts one `array-contains` in the query, called the **driver**. That's `driver` when given; otherwise scope, then people, then staff.
  - `candidates` lists every array filter that's set, so the caller can pick the cheapest driver.
- `chooseDriver(counts: Partial<Record<DriverKind, number>>): DriverKind | undefined` returns the candidate with the smallest count, breaking ties in the order scope, people, staff.
  - It puts the date range and `typeId` (when exactly one) in the query.
  - Everything else goes in `residual`.
  - `exact` is true when `residual` filters nothing.
- `matchesAction(a, f, ctx: { today: string; staffId?: string; nameMatches?: string[][] })` and `planActionQuery(f, ctx)`.
  - Search requires every word to match the action text, its `touchpointSubject`, or one of `nameMatches[i]` (people ids).
  - Sort order is due date ascending, and done actions by `completedAt` descending.
- `QueryClause` and `OrderClause` are plain serialisable objects (`{ field, op, value }` and `{ field, dir }`), so callables can build queries from them.
- `filterTouchpoints` and `filterActions` are rewritten on top of `matchesTouchpoint` and `matchesAction`, so the browser and the server share one predicate.

**Steps**

- [ ] **Step 1:** Write failing tests:
  - predicate cases for every filter
  - the plan for scope + staff + dates puts scope in `where` and staff in `residual`, with `exact` false and `candidates` `['scope', 'staff']`
  - the same plan with `driver: 'staff'` puts staff in `where` and scope in `residual`
  - `chooseDriver({ scope: 5000, staff: 400 })` returns `'staff'`, and ties fall back to scope
  - the plan for dates only has `exact` true
  - action search matches by person name ids
  - the existing filter tests still pass, apart from the scope tests updated for behaviour change 1
- [ ] **Step 2:** Run the focused tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: share list predicates and query plans`.

### Task 11: Shared permission check

**Files**

- Modify `src/utils/permissions.ts`, `src/utils/permissions.test.ts` and `src/stores/auth.store.ts`.

**Interfaces**

- `resolveRole(staff: Staff, roles: readonly Permission[]): Permission | null`. This moves verbatim from `auth.store` `userRole`, including the merge of several roles.
- `canAccess(staff: Staff | null | undefined, roles: readonly Permission[], pageId: PermissionId, action?: PermissionAction): boolean`. This is today's `hasAccess` logic.
- `auth.store` `userRole` and `hasAccess` delegate to them, with no behaviour change.

**Steps**

- [ ] **Step 1:** Write failing tests:
  - admin always passes
  - no role allows only `my_data` view
  - a disabled page fails
  - an action flag is required for non-view actions
  - merged roles behave as today
- [ ] **Step 2:** Run the focused test. Expected: FAIL.
- [ ] **Step 3:** Implement and delegate.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `refactor: share the page permission check`.

### Task 12: `queryTouchpoints` and `queryActions` callables

**Files**

- Create `functions/src/lists.ts` and `functions/test/lists.test.ts`.
- Modify `functions/src/index.ts`, `firestore.indexes.json` and `docs/crm-data-reference.md`.

**Interfaces**

Input:

- `queryTouchpoints({ filters, pageSize, cursor?, today })`
- `queryActions({ filters, pageSize, cursor?, today, nameMatches? })`

Behaviour:

- Both require sign-in.
- They load the caller's staff record by email, and the roles from `permissions`.
- They require `canAccess`. Use the page ids that `src/constants/permissions.ts` gives the Touchpoints and Actions pages.
- When the plan has more than one `candidates` entry, they first `count()` each candidate with the date range, about one read each. They then plan again with `chooseDriver(counts)`, so they read the smaller side. They reuse the driver's count as the total when the plan is exact.
- They build the query from the Task 10 plan and read in batches of 100, applying `residual`.
- They log `{ reads, ms, truncated, driver }` per call.
- They stop at `pageSize`, at the end of the results, or at the scan cap of `LIST_SCAN_CAP = 5000`.

Output:

- `{ items, nextCursor?, total?, truncated }`
- `nextCursor` is `{ sortValue, id }`.
- `total` is a `count()`, present only when the plan is `exact`.
- `truncated` is true when the cap was hit.

Exports: `onCall({ region: REGION })`. Add indexes for every plan shape the tests use.

**Steps**

- [ ] **Step 1:** Write failing emulator tests:
  - scoped results, newest first
  - paging across two batches with no duplicates
  - `reads the smaller side`: scope + staff, where the staff member has far fewer touchpoints, uses `driver: 'staff'` and returns the same items
  - residual filtering, with a total only when exact
  - `truncated` when the cap is lowered to 3
  - `permission-denied` for a staff member without access
  - `unauthenticated` without auth
  - action search by person name ids
- [ ] **Step 2:** Run `npm run test:functions`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm run test:functions`, then `npm --prefix functions run typecheck`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: serve the touchpoint and action lists from callables`.

### Task 13: Touchpoints list on the callable

**Files**

- Create `src/services/crmLists.service.ts`.
- Modify `src/composables/useTouchpointList.ts`, `src/views/crm/TouchpointsView.vue` and `src/components/crm/touchpoints/TouchpointTimeline.vue` (remove the `engagements` fallback if nothing else needs it).
- Modify `docs/crm-data-reference.md`.

**Interfaces**

- `type ListCursor = { sortValue: string; id: string }` and `type ListPage<T> = { items: T[]; nextCursor?: ListCursor; total?: number; truncated: boolean }`
- `queryTouchpointsPage(input): Promise<ListPage<Engagement>>` and `queryActionsPage(input): Promise<ListPage<ActionItem>>`, through `httpsCallable`.
- `useTouchpointList` pages through the callable with a cursor stack, and caches each page by filters and cursor in the activity cache for 5 minutes. It clears the cache on this browser's saves.
- Filters stay in the URL; the page number leaves it (spec behaviour change 2).
- `truncated` shows: "Showing the newest matches only. Narrow the dates or filters to see older ones."
- The page no longer reads `crmStore.engagements`.

**Steps**

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test` and `npm run lint:types`.
- [ ] **Step 3:** Commit: `feat: page the touchpoints list from the server`.

### Task 14: Actions list on the callable

**Files**

- Modify `src/composables/useActionList.ts`, `src/views/crm/ActionsView.vue` and `src/components/crm/actions/ActionListItem.vue`. That last file is the user's work in progress; see the Global Constraints.
- Modify `docs/crm-data-reference.md`.

**Interfaces**

- `useActionList` pages through `queryActionsPage`.
  - Before calling, it resolves `nameMatches`: for each search word, the ids of people whose names contain it, at most 200, from `crm.store`.
  - It caches results like Task 13.
- The "mine open" and "mine overdue" counts come from `count()` through two new service functions. Add them to `crmActivity.service.ts` with indexes.
- `ActionListItem` shows `action.touchpointSubject` instead of looking up the touchpoint, and opens the touchpoint through `useCrmActivityStore().touchpoint(id)`.

**Steps**

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test` and `npm run lint:types`.
- [ ] **Step 3:** Commit: `feat: page the actions list from the server`.

---

## Phase 5 — Insights by counting

### Task 15: Client-set flags and answer keys

**Files**

- Modify `src/utils/crmWrites.ts`, `src/utils/levels.ts`, `src/utils/crmDerived.ts`, `src/types/index.ts`, `src/types/crm.ts`, and their tests.

**Interfaces**

- `ActionItem.completedOnTime?: boolean`. It's set on every planned action as `Boolean(completedAt) && completedAt.slice(0, 10) <= dueDate`.
- `LevelHistoryEntry.direction?: 'up' | 'down' | 'set'`. `planLevelHistory` sets it: `set` when there's no `from`.
- `Engagement.fieldValueKeys?: string[]`, which is trigger-owned. Add it to `TRIGGER_OWNED_FIELDS.engagements`.
- `fieldValueKeysFor(e: Pick<Engagement, 'clientId' | 'stakeholderIds'>, ctx: { people: ReadonlyMap<string, Pick<Stakeholder, 'fields'>>; unitValues: (unitId: string, field: CustomFieldDefinition) => string[]; fields: readonly CustomFieldDefinition[] }): string[]`
  - For each field that applies to people or organisations, it gives the union of the people's answers, or failing that `unitValues(clientId, field)`.
  - Each value is a `${fieldId}:${value}` token, plus `${fieldId}:` when there are none.
  - The result is sorted and unique.
- `fieldValueKeysFromIndex(index, people, fields)` builds `ctx` for the browser from `resolveFieldValues`.

**Steps**

- [ ] **Step 1:** Write failing tests:
  - the `completedOnTime` cases: early, same day, late, open
  - `direction` up, down and set
  - `fieldValueKeysFor`: people's answers win, the unit fallback applies, the none token appears, multi-valued people union
  - a fixture where counting tokens per value equals `activityByField`'s breakdown
- [ ] **Step 2:** Run the focused tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add completion, level direction and answer keys`.

### Task 16: Server answer keys, restamp jobs and backfill stages

**Files**

- Modify `functions/src/recompute.ts`, `functions/src/reads.ts`, `functions/src/handlers.ts`, `functions/src/jobs.ts`, `functions/src/index.ts`, `src/utils/crmJobs.ts` and `src/utils/crmDerived.ts`, and their tests.
- Modify `docs/crm-data-reference.md`.

**Interfaces**

- `recomputeTouchpoint` also writes `fieldValueKeys`. That uses `loadFieldContext()`, which reads custom field definitions and the unit chain's answers, together with the people it already reads.
- New job kinds:
  - `restampFieldsPerson`, over `stakeholderIds array-contains`
  - `restampFieldsUnit`, over `scopeIds array-contains`
  - `restampFieldsAll`, over all engagements

  Each has one `touchpoint` stage.

- New change detectors: `fieldsChanged(before, after)` for people and units, and `fieldDefinitionChanged(before, after)`.
- Handlers queue the matching job:
  - `handleStakeholderWritten` when a person's answers change
  - `handleUnitWritten` when a unit's answers change
  - a new `handleCustomFieldWritten`, exported as the `onCustomFieldWritten` trigger on `configurations/master/customFields/{id}`
- Backfill stages fix the client-set fields older records lack:
  - the action stage sets `completedOnTime`
  - the level-history stage sets `direction`
  - the touchpoint stage sets `fieldValueKeys`

**Steps**

- [ ] **Step 1:** Write failing tests:
  - `recomputeTouchpoint writes answer keys from people then unit`
  - `changing a person's answer queues restampFieldsPerson`
  - `changing a unit's answer queues restampFieldsUnit`
  - `a new field queues restampFieldsAll`
  - `backfill fills completedOnTime, direction and answer keys`
  - pure tests for the new detectors and the `jobStages` entries
- [ ] **Step 2:** Run `npm run test:functions` and `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run both commands, plus the typecheck. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: keep touchpoint answer keys and backfill new flags`.

### Task 17: Remove the digests

**Files**

- Modify `src/utils/crmDerived.ts`, `src/utils/crmJobs.ts`, `functions/src/recompute.ts`, `functions/src/handlers.ts`, `functions/src/jobs.ts`, `functions/src/index.ts` and their tests.
- Modify `firestore.indexes.json`, `src/services/firebase.service.ts` (`wipeDatabase` list), `README.md` and `docs/crm-data-reference.md`.

**Interfaces**

Removed:

- `digestDocId`, the digest row builders, `DigestKind`, `DigestMove` and `digestMove` (keep `dayKeyOf` and `optionalDayKeyOf` only if something still uses them)
- `syncDigestRow` and `syncDigestRowOrLog`
- the handlers' digest calls
- `onLevelHistoryWritten` and its handler
- the `clearDigests` and digest-only backfill stages
- the `crmDigests.rows` index override

Added:

- `crmDigests` goes on the wipe list.
- The README's deploy notes say: "If phase 1 was deployed, delete the `crmDigests` collection."

**Steps**

- [ ] **Step 1:** Remove the code and its tests, and update the remaining tests (for example the `jobStages('backfill')` order).
- [ ] **Step 2:** Run `npm test`, `npm run test:functions`, the typecheck and the build. Expected: PASS.
- [ ] **Step 3:** Commit: `refactor: remove insights digests`.

### Task 18: `crmInsights` counting callable

**Files**

- Create `src/utils/insightsActivity.ts` and its test.
- Create `functions/src/insights.ts` and `functions/test/insights.test.ts`.
- Modify `functions/src/index.ts`, `firestore.indexes.json` and `docs/crm-data-reference.md`.

**Interfaces**

Types and pure helpers in `src/utils/insightsActivity.ts`:

- `type InsightsActivityInput = { range: { from: string; to: string }; today: string; scope?: { unitId: string; includeSubUnits: boolean }; personIds?: string[]; scopePersonIds?: string[]; typeIds: string[]; introductionTypeIds: string[]; staffIds: string[]; fields: Array<{ id: string; values: string[] }> }`
- `type InsightsActivity = { touchpoints: number; byType: Record<string, number>; untyped: number; introductions: number; byStaff: Record<string, { touchpoints: number; introductions: number }>; byField: Record<string, Record<string, number>>; steps: { due: number; onTime: number }; levels: { up: number; down: number } }`
- `insightsReadMode(input): 'count' | 'readScoped' | 'readPeople'`. Two fixed rules, chosen for clarity:
  - `readPeople` when `personIds` is set. People filters are usually the narrowest, so the Function reads those people's activity once and applies the unit scope in memory.
  - Otherwise every figure is a `count()`, except the staff and field breakdowns under a unit scope. Those use `readScoped`: the scope's touchpoints in the range are read **once** and grouped in memory for every breakdown together.
  - The module comment states both rules.
- `activityFromRecords(touchpoints, actions, levelHistory, input): InsightsActivity`, built on the existing pure semantics and de-duplicated by id

The callable:

- `crmInsights(input)` requires sign-in and `canAccess` for the Insights page id.
- It runs `count()` queries, or a bounded read, per the mode:
  - level history uses `subjectId in` chunks of `scopePersonIds`
  - people filters use `stakeholderIds array-contains-any` chunks, de-duplicated
- It returns `InsightsActivity`.
- It logs `{ reads, ms, mode }` per call.
- Add indexes for each count shape.

**Steps**

- [ ] **Step 1:** Write failing tests:
  - pure tests for `insightsReadMode` and `activityFromRecords`
  - emulator parity tests that seed touchpoints, actions and level history. For each case, `crmInsights` equals today's `computeKpis`, `levelMovement`, `activityByStaff`, `activityByType` and `activityByField` computed over the same arrays:
    - `matches browser figures with no filter`
    - `matches with a unit scope`
    - `matches with a people filter`
  - `permission-denied without Insights access`
- [ ] **Step 2:** Run `npm test` and `npm run test:functions`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run both commands, plus the typecheck. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: count insights activity on the server`.

### Task 19: Insights and field usage in the browser

**Files**

- Create `src/services/crmInsights.service.ts`.
- Modify `src/composables/useCrmInsights.ts`, the Insights components that read activity, `src/composables/useCustomFieldAdmin.ts` and `src/services/crmActivity.service.ts` (adding the overdue-list and field-usage queries).
- Modify `docs/crm-data-reference.md`.

**Interfaces**

`useCrmInsights`:

- Builds `InsightsActivityInput` from the filters and reference data. With people filters set, it sends the matching person ids.
- Calls `crmInsights` and caches the result by input for 5 minutes, clearing it on saves.
- Feeds the activity widgets from `InsightsActivity`. Reference-only widgets are unchanged.
- Fetches the overdue list with a direct query (open, due before today, limit 101), filtered to the scope in the browser, capped at 100, with a total.

`useCustomFieldAdmin`:

- `usageOf` counts reference records in memory, plus `count()` on touchpoints by `answeredFieldIds` and by `multiValuedFieldIds`.
- `usageOf` becomes async, and its callers await it.

Neither reads `crmStore.engagements`, `actions` or `levelHistory` any more.

**Steps**

- [ ] **Step 0 (controller):** Before dispatching, note the Insights figures on the dev emulator for three views: no filter, one unit, and one owner. Task 21 compares against these.
- [ ] **Step 1:** Implement. Keep the existing `insights.test.ts` passing; the pure functions still serve the read path.
- [ ] **Step 2:** Run `npm test` and `npm run lint:types`.
- [ ] **Step 3:** Commit: `feat: read insights and field usage from server counts`.

---

## Phase 6 — Clean-up

### Task 20: Remove the activity arrays and guard against whole reads

**Files**

- Modify `src/stores/crm.store.ts`, `src/utils/orgRollups.ts`, `src/utils/insights.ts`, `src/composables/useProjectDetail.ts`, `src/views/ClientQuoteReviewView.vue`, `src/services/types.ts` and `src/services/firebase.service.ts`.
- Delete `src/utils/derivedParity.ts` and its test.
- Create `src/guards/noWholeActivityReads.test.ts`.
- Modify `docs/crm-data-reference.md` and `README.md`.

**Interfaces**

Removed:

- From `crm.store`: `engagements`, `actions`, `levelHistory`, `engagementLookup`, `actionLookup`, `actionsByTouchpoint`, the activity part of `refresh()`, `STALE_AFTER_MS`, `invalidate()` and its callers, and `patchInfluenced`.
- The parity check and `checkDerivedParity`. Note in the data doc that the rebuild is the repair tool.
- The activity members of `RollupData` and `InsightsData`.
- `getAllEngagements`, `getActions`, `getLevelHistory` and any unused `getEngagementsByClient` from `IDataProvider` and `firebase.service.ts`.

Changed:

- `applyWriteSet` only forwards to `useCrmActivityStore().noteWriteSet`.
- `ensureLoaded` waits only for the reference syncs and the config lists.

Added:

- The guard test reads every file under `src/` and `functions/src/`, except tests, and fails if:
  - it contains `getAllEngagements`, `getActions(` or `getLevelHistory(`
  - or it calls `getDocs`/`onSnapshot` directly on `collection(db, 'engagements' | 'actions' | 'levelHistory')` without `query(`

**Steps**

- [ ] **Step 1:** Write the guard test. Run it. Expected: FAIL while `crm.store` still reads whole collections.
- [ ] **Step 2:** Remove everything listed. Fix the type errors this surfaces.
- [ ] **Step 3:** Run `npm test`, `npm run test:functions`, the typecheck and `npm run lint:types`. Expected: PASS, with only the known errors.
- [ ] **Step 4:** Commit: `refactor: remove whole activity reads from the crm store`.

### Task 21: End-to-end check on the emulators (controller)

- [ ] **Step 1:** Start `npm run dev` and sign in as an emulator debug account. Run Admin › Maintenance › Rebuild, and wait for `done`.
- [ ] **Step 2:** Check that a person page and an organisation page:
  - page their timeline with Previous and Next
  - show "Touchpoints in the period" and "Overdue next steps"
  - pick up a new touchpoint after a save
- [ ] **Step 3:** Open a touchpoint from a timeline and from the Actions list. Edit it, complete an action, then delete it. Expected: the pages update, with no duplicated or missing rows.
- [ ] **Step 4:** Check that the reminders badge counts your overdue actions, and changes when one is completed.
- [ ] **Step 5:** Check that the Touchpoints and Actions lists respond to filters, paging, search by a person's name, and the truncated message (with the cap lowered locally if needed).
- [ ] **Step 6:** Compare Insights with and without filters against the figures noted before Task 19. Then check that custom-field usage shows in Admin › Fields.
- [ ] **Step 7:** In the network panel, check that opening a CRM page after 60 seconds issues no whole-collection reads.
- [ ] **Step 8:** Run `npm test`, `npm run test:functions` and `npm run lint:types`. Then check every query and count in Tasks 3, 8, 9, 12, 14 and 18 against `firestore.indexes.json`, and `docs/crm-data-reference.md` against the code. Fix any gaps in a `docs:` or `fix:` commit.
- [ ] **Step 9:** Add a "Keeping costs in check" section to the README:
  - set a Firebase budget alert, for example at £20 a month
  - where the `[crm]` read logs appear and how to read them
  - the expected daily reads at the team's size, from spec §9
  - the levers if costs rise: pause listeners in background tabs, or add combined keys for scoped breakdowns
