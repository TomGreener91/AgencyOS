# CRM Data Reference

For the map of every Postgres table, see [postgres-data-model.md](postgres-data-model.md). For what Firestore still holds, see [firestore-data-model.md](firestore-data-model.md).

This file describes how CRM data is stored, read, written and cached **in the code as it is today**. It is not a plan. The design of the move to Postgres is in [the migration design](superpowers/specs/2026-12-01-postgres-migration-design.md). Do not describe planned features here as if they exist.

It is written for the project's lead developer and for coding agents. Paths are relative to the repo root, and the links resolve from this file.

---

## 1. Overview

- The CRM runs on Postgres. The browser never talks to the database: all access goes through `dataService`, an [`ApiDataProvider`](../src/services/apiData.service.ts), which calls the single `api` Firebase Function (`GET`, `PUT`, `POST` and `DELETE` routes under `/crm/` and `/settings/`) with the signed-in user's Firebase ID token. [Routes and access](#routes-and-access) lists every route and the permission it needs. `ApiDataProvider` inherits the other modules' methods, still on Firestore, from [`FirebaseDataProvider`](../src/services/firebase.service.ts), which declares the CRM methods abstract and holds no CRM code. `firestore.rules` deny the browser any read or write on `organisations`, `people`, `touchpoints`, `actions` and `backgroundJobs`.
- The CRM's records are Postgres tables ([postgres-data-model.md](postgres-data-model.md)): organisations (and their sub-units), people, touchpoints, actions, the config lists, the custom fields and their answers, and the `project` rows the CRM reads. Only current state is kept: levels and roles have no history.
- Projects are in both databases for now. The CRM reads its projects, and saves their relationship fields, in the Postgres `project` tables. The Projects module still reads and writes Firestore `projects/{id}`, so a project created there is not in Postgres. See [Where the CRM data lives](#2-where-the-crm-data-lives).
- The CRM holds its reference records whole in one Pinia store, [`crm.store.ts`](../src/stores/crm.store.ts), and filters, sorts and rolls up in the browser. `organisations`, `people` and `projects` are read once from the API, then re-read with `reload()`. `touchpoints` and `actions` are never read whole: the person and organisation pages, the touchpoint view and forms, saves, reminders, Insights and custom field usage read through the [activity API](#direct-activity-queries) and the `crmActivity` store's session cache. The Touchpoints and Actions lists read cursor pages from the [list routes](#postgres-api-lists), and Insights reads its activity figures from the [insights route](#postgres-api-insights). The browser does not load quote versions: the API computes each project's `approvedRevenue`. See [How the CRM reads](#4-how-the-crm-reads).
- Config lists and custom fields (tags, touchpoint types, level names and so on) are read from the API and loaded whole by a second store, `configLists.store.ts`.
- The `functions/` package (the `crm` Functions codebase) exports one Function, `api`. See [Cloud Functions](#6-cloud-functions).
- `firestore.indexes.json` holds no CRM indexes: the CRM queries run in Postgres. See [Indexes](#7-indexes).
- The derived values (the person activity dates, the unit's `lastTouchpointAt`, `influenced`, `approvedRevenue`, `hasOpenActions`, the action's `open`, `completedOnTime` and `touchpointSubject`, and the Insights field counts) are computed by the Postgres API when it reads. Nothing stores them and the browser never writes them. See [Field ownership](#3-field-ownership).
- `npm run db:seed` (in `functions/`) and the Maintenance reseed fill Postgres with the sample data. The Firestore organisation keeps its persistent IndexedDB cache for the modules that still use it, and the CRM no longer reads through it. See [Caching](#8-caching).

---

## 2. Where the CRM data lives

"Loaded whole" means the CRM store holds the entire collection in memory, read once per session. See [How the CRM reads](#4-how-the-crm-reads).

### Postgres tables

| Records                                                                      | Tables (see [postgres-data-model.md](postgres-data-model.md))                                                                   | Written by                                                                                                                    | Loaded whole by the CRM                                                                |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Organisations and sub-units                                                  | `organisation`, `organisation_owner`, `organisation_tag`, `organisation_field_answer`                                           | `PUT /crm/organisations/:id`                                                                                                  | Yes: `GET /crm/organisations`.                                                         |
| People                                                                       | `person`, `person_supporting_owner`, `person_sector`, `person_tag`, `person_connection`, `person_field_answer`                  | `PUT /crm/people/:id`                                                                                                         | Yes: `GET /crm/people`.                                                                |
| The CRM's projects                                                           | `project`, `project_person`, `project_tag`, `project_field_answer`, and `quote_group` and `quote_version` for `approvedRevenue` | `PUT /crm/projects/:id/relationship` (relationship fields only)                                                               | Yes: `GET /crm/projects`. Quote versions are not loaded; the API computes the revenue. |
| Touchpoints                                                                  | `touchpoint`, `touchpoint_person`, `touchpoint_staff`, `touchpoint_project`, `touchpoint_tag`, `touchpoint_field_answer`        | `POST /crm/write-sets`                                                                                                        | No: read by the activity, list and insights routes.                                    |
| Actions                                                                      | `action`, `action_person`                                                                                                       | `POST /crm/write-sets`                                                                                                        | No: same.                                                                              |
| Config lists (touchpoint types, levels, playbook sections, tag groups, tags) | `config_item` (by `list`)                                                                                                       | `PUT /settings/config-lists/:key/:id`, `POST .../archive`, `PUT .../order` ([Postgres API: settings](#postgres-api-settings)) | Yes, by `configLists.store`, not `crm.store`: `GET /settings/config-lists/:key`.       |
| Custom fields and their options                                              | `custom_field`, `custom_field_option`; options are addressed as list `cf_{fieldId}`                                             | `PUT` and `DELETE /settings/custom-fields/:id`, and the `cf_` list routes above                                               | Yes, by `configLists.store`: `GET /settings/custom-fields`.                            |
| Sectors and regions the records point at                                     | `sector`, `region`                                                                                                              | Seed only                                                                                                                     | Not read by the CRM routes.                                                            |
| Staff and permissions the API checks                                         | `staff`, `staff_permission`, `permission`                                                                                       | Seed only                                                                                                                     | Read by every request to decide who the caller is and what they may do.                |

The API reads the signed-in caller's staff record and permissions from these Postgres tables, not from Firestore. The Admin pages still edit staff and permissions in Firestore, so changing them there does not change what the API allows until staff move to Postgres.

### Firestore, for the CRM

The rest of the app is still on Firestore, and some of it touches the CRM.

| Firestore path                                                                             | Type and file                                                                        | What the CRM does with it                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `projects/{projectId}`                                                                     | `Project` in [`types/index.ts`](../src/types/index.ts)                               | The Projects module's project: `status`, dates, budget, uplift and so on, written by `addProject`, `updateProject`, `updateProjectStatus` and `approveQuoteAndActivateProject`. Every project write drops `influenced`, `approvedRevenue` and `syncAt` (`withoutServerFields` in [`crmWriteOps.ts`](../src/services/crmWriteOps.ts)). The CRM neither reads this document nor writes the relationship fields on it: it reads and saves the Postgres `project` row. |
| `projects/{projectId}/quotes/{quoteGroupId}/versions/{versionId}`                          | `Quote` in [`types/index.ts`](../src/types/index.ts)                                 | One version of a quote, written by `addQuote`, `updateQuote` and `approveQuoteAndActivateProject`. The CRM reads the Postgres `quote_version` row instead.                                                                                                                                                                                                                                                                                                         |
| `configurations/master/{listKey}/{itemId}`, `configurations/master/customFields/{fieldId}` | `ConfigItem`, `CustomFieldDefinition` in [`types/config.ts`](../src/types/config.ts) | Not read or written by the CRM. The sample seed (`seedDatabase`) still writes a copy of the CRM config lists and custom fields to Firestore, and the base `FirebaseDataProvider` methods for them are overridden by `ApiDataProvider`, so the copy is dead.                                                                                                                                                                                                        |

### Other collections

These are not part of the CRM. The first group is the `rootCollections` list in `wipeDatabase` in [`firebase.service.ts`](../src/services/firebase.service.ts), which is the app's own list of root collections.

| Path                                                             | Purpose                                                                                                                      |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `staff/{staffId}`                                                | Staff profiles. Sub-collections: `history` (rate and capacity), `leave`, `leaveAllowances`.                                  |
| `allocations/{id}`                                               | Resource allocation blocks (project, staff, hours, dates).                                                                   |
| `quoteTemplates/{id}`                                            | Reusable quote templates.                                                                                                    |
| `timesheets/{id}`                                                | Timesheet entries.                                                                                                           |
| `hardware/{id}`                                                  | Hardware inventory items.                                                                                                    |
| `projects/{projectId}/expenses/{id}`                             | Actual project expenses. Not a root collection, but under `projects`.                                                        |
| `uid_to_staff/{uid}`                                             | Maps a Firebase Auth UID to a staff ID. No longer written: the API maps a sign-in to `staff.auth_uid`. Not in the wipe list. |
| `opportunities`                                                  | Listed in the wipe list only. No code reads or writes it now.                                                                |
| `projectExpenses`                                                | Listed in the wipe list only. Expenses now live under `projects/{projectId}/expenses`.                                       |
| `roles`, `sectors`, `regions`, `offices`, `teams`, `permissions` | Listed in the wipe list only. The live copies are under `configurations/master/{name}`.                                      |
| `leave`                                                          | Listed in the wipe list only. Leave now lives under `staff/{staffId}/leave`.                                                 |
| `rateCard`, `rate_card`                                          | Listed in the wipe list only. Legacy names for roles. No code reads or writes them.                                          |

The live non-CRM config collections are `configurations/master/{teams, regions, offices, sectors, roles, permissions}`. `organisation.sector_id` and `organisation.region_id` point at the Postgres `sector` and `region` rows, which the seed copies from the same sample data.

---

## 3. Field ownership

A computed or denormalised field has one owner: the code that works out its value. Every CRM derived field is computed by the Postgres API when it reads (`functions/src/db/`), from the source rows, and is never stored or written by the browser. These are the person activity dates, the unit's `lastTouchpointAt`, `project.influenced` and `approvedRevenue` (`isInfluenced` and `calculateApprovedProjectBudget` over the quote versions), the touchpoint scope fields and `hasOpenActions`, the action `touchpointSubject`, and the touchpoint's `fieldValueKeys`. The pure helpers in [`utils/crmDerived.ts`](../src/utils/crmDerived.ts) (`scopeFieldsFor`, `fieldValueKeysFor`, `derivePersonActivity`, `meetingTypeIds`, `isCompletedOnTime`) stay as the oracles the Postgres tests compare against.

- `action.open` and `action.completedOnTime` are computed by the API's action query (`open` is `completed_at is null`). The browser never sends them and Postgres never stores them.
- A Firestore project write drops `influenced`, `approvedRevenue` and any old `syncAt` (`withoutServerFields` in [`crmWriteOps.ts`](../src/services/crmWriteOps.ts)), so a Postgres-computed value is never stored back.
- An organisation's `lastTouchpointAt` comes from the API. The roll-up counts and totals the pages show are not stored: they are computed in the browser in `utils/orgRollups.ts` from the store's records and the activity counts.

---

## 4. How the CRM reads

[`crm.store.ts`](../src/stores/crm.store.ts) loads the CRM's reference data through `dataService`. Activity (touchpoints and actions) is never read whole: the `crmActivity` store, the API list and insights routes read only what each screen shows. A guard test, [`noWholeActivityReads.test.ts`](../src/guards/noWholeActivityReads.test.ts), fails if code under `src/` or `functions/src/` brings back a whole-collection reader or reads those collections without `query(`.

**Reference data: `organisations`, `people` and `projects`.**

- `ensureLoaded()` reads all three at once: `dataService.getOrganisations()`, `getPeople()` and `getCrmProjects()`, all from the API, together with `useConfigListsStore().ensureLoaded()`. Each read replaces its array. Callers that arrive while a load is running share one promise (`loadPromise`), and once `isLoaded` is true it returns at once. `isLoaded` turns true once all three are read and the config lists have loaded.
- `reload(kind?)` re-reads `'organisations'`, `'people'` or `'projects'` (all three when no kind is given), for when another browser has changed them. Nothing calls it on a timer, so another user's changes show after a page reload or a `reload()`.
- A failed read is logged as `[crm] loading reference records failed` and shows the toast "Unable to load CRM data.". `isLoaded` stays false, so the next `ensureLoaded()` tries again. Callers use `void crmStore.ensureLoaded()`, so it never rejects.
- Linked person and organisation pages fetch their own record (`useReferenceRecord`, through `dataService.getOrganisationById(id)` or `getPeople([id])`) before the store has loaded, so they show at once. The store's record wins once it holds one, and no fetch happens after the store has loaded. Once `isLoaded` is true, only the store counts: a record it doesn't hold reads as not found, even if the fetch found it, so a deleted record doesn't stay on screen.
- **Edits wait for the store.** On those pages, `canEdit`, `canLog` and (on the organisation page) `canCreateProject` need `isLoaded` and `isHeld`, which is `personLookup.has(id)` in `usePersonDetail` or `orgIndex.byId.has(id)` in `useOrganisationDetail`. A save of a record the store doesn't hold would take the create path in `crm.service.ts` (`savePerson` or `addOrganisation` instead of the update), which overwrites a person's `createdAt` and `createdBy`.
- The three arrays are `shallowRef`s. Every write assigns a new array, and nothing mutates the arrays or their records in place.
- Records from the API carry no `syncAt`, so the activity cache takes no version: `useTimeline` and `useUnitActivityCounts` pass `undefined`, and cached pages and counts live out their five minutes or until a local save.

**Quotes are not loaded.** `GET /crm/projects` computes each project's `influenced` and `approvedRevenue` in Postgres (below). `getCrmProjects` exists only for the CRM and `FirebaseDataProvider` declares it abstract; the Projects module keeps `getProjects` on Firestore until plan 2.

**After writes.**

- After the CRM's own reference writes (now through the API), the store upserts the record the server returned into its array. It does not reload. A relationship save returns the project with its `influenced` recomputed. `useProjectCreate.ts` prepends a new project to `crmStore.projects`.
- Activity writes go through `applyWriteSet`: `useCrmActivityStore().noteWriteSet` drops the affected cached pages and returns the people involved, then `refreshPeople` re-reads them.

### Postgres API reads

The routes are in [`functions/src/api/routes/crm.ts`](../functions/src/api/routes/crm.ts) and the loaders in [`functions/src/db/records/crm.ts`](../functions/src/db/records/crm.ts). Each route runs `authorise` first, with access `[['crm', 'view'], ['touchpoints', 'view']]` (either is enough).

| Route                        | Answers                                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /crm/organisations`     | `{ organisations: Organisation[] }` from `loadOrganisations(db)`.                                                                                         |
| `GET /crm/organisations/:id` | `{ organisation }`, or 404.                                                                                                                               |
| `GET /crm/people`            | `{ people: Person[] }` from `loadPeople(db, ids?)`. `ids` is a comma list or repeated parameter of `[\w-]+` ids, at most 500 (Zod); without it, everyone. |
| `GET /crm/people/:id`        | `{ person }`, or 404.                                                                                                                                     |
| `GET /crm/projects`          | `{ projects: Project[] }` from `loadCrmProjects(db, ids?)`; `ids` as for people.                                                                          |
| `GET /crm/projects/:id`      | `{ project }`, or 404.                                                                                                                                    |

- Records are the app's types: join-table ids sorted ascending, `fields` from the answer tables (left out when there are none), timestamps as ISO strings, dates as `YYYY-MM-DD`, and no `syncAt`. A column with no value is left out, except the required strings `sectorId`, `contactEmail`, `createdBy`, `description`, `startDate` and `dueDate`, which come back as `''`.
- The derived values are computed in the same query: organisation `lastTouchpointAt` (touchpoints logged against the unit or involving its people, no sub-units), the person activity dates (`LEFT JOIN LATERAL` over `touchpoint_person` and `action_person`), and project `influenced`. `approvedRevenue` runs `calculateApprovedProjectBudget` over the approved quote versions read in a second query. [postgres-data-model.md](postgres-data-model.md#reads) lists the rules.
- Every query has an index test (`expectIndexScan`) in [`crmRecords.test.ts`](../functions/test/db/crmRecords.test.ts), and `npm run db:check` times the three loaders against the real database.

### Postgres API: activity

The routes are in [`functions/src/api/routes/crm.ts`](../functions/src/api/routes/crm.ts), the loaders in [`functions/src/db/records/activity.ts`](../functions/src/db/records/activity.ts) and the queries in [`functions/src/db/queries/activity.ts`](../functions/src/db/queries/activity.ts). Each is a `GET` with access `[['crm', 'view'], ['touchpoints', 'view']]` (either is enough; `field-usage` also accepts `admin` `manage_config`, so an admin without CRM view can count a field's usage), and every query value is checked with Zod (a 400 otherwise). Dates are `YYYY-MM-DD`, and a range or cursor must send both halves.

| Route                                      | Answers                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `GET /crm/activity/timeline`               | `{ items: Touchpoint[], next? }` from `timelinePage`. `pageSize` 1–200 (default 25).                         |
| `GET /crm/activity/timeline/count`         | `{ count }` from `countTimeline`.                                                                            |
| `GET /crm/activity/touchpoints/:id`        | `{ touchpoint }`, or 404.                                                                                    |
| `GET /crm/activity/actions/:id`            | `{ action }`, or 404.                                                                                        |
| `GET /crm/activity/actions?touchpointIds=` | `{ actions }` from `actionsForTouchpoints`, by due date then id. At most 500 ids.                            |
| `GET /crm/activity/overdue/count`          | `{ count }` from `countOpenOverdueActions`.                                                                  |
| `GET /crm/activity/overdue`                | `{ items, total }` from `overdueActions`, earliest due first, at most `INSIGHTS_OVERDUE_CAP` + 1.            |
| `GET /crm/activity/mine/overdue`           | `{ actions }` from `ownOverdueActions` for the caller, at most `OWN_OVERDUE_CAP`.                            |
| `GET /crm/activity/mine/counts`            | `{ open, overdue }` for the caller.                                                                          |
| `GET /crm/activity/field-usage/:fieldId`   | `{ records, multiValued }`: touchpoints answering the field, and those holding more than one of its options. |

- **Scope.** A record's units are its organisation and its people's organisations (the rule `scopeFieldsFor` encoded). A unit without sub-units matches a record with that unit among its units; with sub-units, a record with any unit in `unitSubtree(id)`. A person's timeline is their `touchpoint_person` rows. Actions use their own `organisation_id` and `action_person` people, as `recomputeAction` did, not their touchpoint's.
- **Loop guard.** `unitSubtree` is a recursive CTE with `CYCLE id SET is_cycle USING path`, so a parent loop ends the walk and each unit comes back once.
- **Overdue** is open (`completed_at is null`) and `due_date < today`, where `today` comes from the browser.
- **Derived values** are computed when read: touchpoint `hasOpenActions`, action `open`, `completedOnTime` (completed on or before the due date, read in UTC) and `touchpointSubject`.
- Tests: [`activity.test.ts`](../functions/test/db/activity.test.ts) checks every query against the seed arrays and the browser's helpers, with `expectIndexScan` tests for the timeline (`touchpoint`, `touchpoint_person`) and overdue actions (`action`). `npm run db:check` times `timelinePage`, `countTimeline` and `overdueActions`.

### Postgres API: lists

The Touchpoints and Actions pages read cursor pages from two routes in [`functions/src/api/routes/crm.ts`](../functions/src/api/routes/crm.ts), through [`services/crmLists.service.ts`](../src/services/crmLists.service.ts) (`queryTouchpointsPage`, `queryActionsPage`). The queries are in [`functions/src/db/queries/lists.ts`](../functions/src/db/queries/lists.ts) and the bodies in [`functions/src/api/schemas/lists.ts`](../functions/src/api/schemas/lists.ts). Both are `POST` because the filters are a JSON body, with access `[['touchpoints', 'view']]`.

| Route                         | Body                                                                                        | Answers                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `POST /crm/lists/touchpoints` | `TouchpointsPageInput`: `{ filters: Partial<TouchpointFilters>, pageSize, cursor?, today }` | `ListPage<Touchpoint>` from `touchpointsPage`: `{ items, nextCursor?, total, truncated: false }`. |
| `POST /crm/lists/actions`     | `ActionsPageInput`: `{ filters: Partial<ActionFilters>, pageSize, cursor?, today }`         | `ListPage<ActionItem>` from `actionsPage`, for the caller.                                        |

- **Filters run in SQL**, as `matchesTouchpoint` and `matchesAction` read them. Touchpoints: scope (the timeline's unit rule, `timelineIdsQuery`; sub-units unless `subUnits` is `false`), types (`type_id`), staff (`touchpoint_staff` or `created_by`), people (`touchpoint_person`), shown projects (`touchpoint_project.shown`), `from` and `to` (inclusive), open actions (an action with `completed_at` null). Actions: status (`open` by default; `overdue` is open with `due_date < today`; `done`; `all`), `mine` (`owner_id` is the caller's own staff id, never a value from the body), owners, and scope (`actionInScope`).
- **Search.** The search is split with `searchWords` and every word must match. A touchpoint word matches its subject or notes. An action word matches its text, its touchpoint's subject, or the full name of one of its `action_person` people, so the browser no longer sends `nameMatches`. Each word is matched with `ILIKE '%word%' ESCAPE '\'`, with `%`, `_` and `\` escaped, so they match as plain text. The text is decomposed (`normalize(..., NFD)`) and its combining marks dropped first, so `cafe` finds `Café` as `normaliseSearchText` does.
- **Order and cursor.** Touchpoints: `date desc, created_at desc, id desc` (`filterTouchpoints` plus an id tie-break), and `sortValue` is `<date>|<created_at>` (UTC ISO with microseconds, e.g. `2026-11-26|2026-11-26T10:00:00.000000Z`). Actions: open ones by `due_date, id`, then done ones by `completed_at desc, id` (`filterActions` plus an id tie-break); `sortValue` is `open|<due_date>` or `done|<completed_at>`. The query builds the sort value itself, so it reads back exactly, and the next page starts strictly after `(sortValue, id)`.
- **Totals.** `total` is an exact `count(*)` of the filters, on every page. `truncated` is always `false`.
- **Validation (Zod, 400 otherwise).** `pageSize` 1–200, `today` a real date, `from` and `to` a real date or `''`, id lists of `[\w-]+` (at most 500), `status` one of the four, and a cursor of the list's shape with real dates. Unknown keys (an older browser's `nameMatches`, any staff id) are stripped.
- Tests: [`lists.test.ts`](../functions/test/db/lists.test.ts) pages every filter case, alone and combined, three rows at a time, and checks the result equals `filterTouchpoints` or `filterActions` over the same records (the oracle's input is sorted by id first, so its stable sort breaks ties as the SQL does). It also checks that `%` and `_` match as text, with `expectIndexScan` for the default Touchpoints page (`touchpoint`, by `date, created_at, id`) and the default Actions page (`action`, by owner and due date). [`api.test.ts`](../functions/test/db/api.test.ts) covers the routes, `mine` and the 400s. `npm run db:check` times both default pages.

### Postgres API: insights

Insights reads its activity figures from `POST /crm/insights/activity` in [`functions/src/api/routes/crm.ts`](../functions/src/api/routes/crm.ts), through [`services/crmInsights.service.ts`](../src/services/crmInsights.service.ts) (`fetchInsightsActivity`, same signature as before). The body is `InsightsActivityInput` (`range`, `today`, `scope?`, `personIds?`, `typeIds`, `introductionTypeIds`, `staffIds` and `fields`, in [`utils/insightsActivity.ts`](../src/utils/insightsActivity.ts)), validated by [`functions/src/api/schemas/insights.ts`](../functions/src/api/schemas/insights.ts), and access is `[['crm', 'view']]`. `insightsActivity(db, input)` in [`functions/src/db/queries/insights.ts`](../functions/src/db/queries/insights.ts) answers it with one query of `GROUP BY`s and returns `InsightsActivity` with `truncated` always `false`.

- **What is counted.** With `personIds`: touchpoints with one of those people (`touchpoint_person`) and actions with one (`action_person`); the browser already narrowed the people to the scope, so the scope is not applied again. Else with a `scope`: touchpoints by the timeline's unit rule (`timelineIdsQuery`) and actions by `actionInScope`. Else everything. Touchpoints by `date` and actions by `due_date`, both `between from and to` (inclusive).
- **Figures.** `touchpoints` is the count. `byType` counts the listed and introduction types; `untyped` is the total less those, so it includes unlisted types. `introductions` sums the introduction types. `byStaff` counts, per listed staff member in `touchpoint_staff`, their touchpoints and those of an introduction type. `steps.due` counts the actions; `steps.onTime` those with `(completed_at at time zone 'UTC')::date <= due_date`, as `isCompletedOnTime` reads the ISO string. Zero counts are left out of `byType`, `byStaff` and `byField`.
- **Field answers** (`byField`, per listed value and `none`). A touchpoint's answer to a field is its people's (`person_field_answer`); failing that its organisation's own (`organisation_field_answer`), or, when the field has `inherit_in_tree`, the nearest ancestor's that has one. The ancestors are walked with a recursive CTE with a `CYCLE` clause, so a parent loop ends. A touchpoint counts once per value it has, and under `none` when it has no answer. Only fields whose `applies_to` includes `person` or `organisation` are counted; any other field id gets `{}`. This is `fieldValueKeysFor` and `unitValuesFromChain`, worked out at read time instead of stored in `fieldValueKeys`.
- **Validation (Zod, 400 otherwise).** `range.from`, `range.to` and `today` are real dates. Id lists are `[\w-]+`: at most 500 type, introduction type, staff and value ids, at most 10,000 `personIds`, at most 200 fields. `scope` needs both `unitId` and `includeSubUnits`.
- Tests: [`insights.test.ts`](../functions/test/db/insights.test.ts) checks the figures equal `activityFromRecords` over the same records, narrowed to the scope as the browser does, with `fieldValueKeys` from `fieldValueKeysFor`. Cases: no filters, a unit scope with and without sub-units, a scope in a parent loop, a people filter (and one matching no one), a staff filter, a period with no touchpoints, a whole year, a field answered by the organisation when the person has none, and a field only projects answer. [`api.test.ts`](../functions/test/db/api.test.ts) covers the route, the 400s and the 403. `npm run db:check` times this quarter's default request.

### Postgres API writes

The routes are in the same file, the body schemas in [`functions/src/api/schemas/crm.ts`](../functions/src/api/schemas/crm.ts) and the writes in [`functions/src/db/writes/crm.ts`](../functions/src/db/writes/crm.ts). Each runs `authorise` first, validates its body with Zod (unknown keys are stripped, so a derived field a client still sends is dropped), saves in one transaction and answers with the record reloaded by the loaders. The id in the body must equal the id in the path (400 otherwise).

| Route                                | Access (any one)                                       | Body                                                 | Answers            |
| ------------------------------------ | ------------------------------------------------------ | ---------------------------------------------------- | ------------------ |
| `PUT /crm/organisations/:id`         | `crm` `edit_organisation`, `crm` `create_organisation` | `{ organisation }`                                   | `{ organisation }` |
| `PUT /crm/people/:id`                | `crm` `manage_contacts`, `crm` `edit_organisation`     | `{ person, fields? }`                                | `{ person }`       |
| `PUT /crm/projects/:id/relationship` | `crm` `edit_organisation`, `crm` `create_organisation` | `{ project }`: `id` and the relationship fields only | `{ project }`      |
| `POST /crm/write-sets`               | `touchpoints` `create`, `touchpoints` `edit`           | a `CrmWriteSet`, at most 200 records in all          | 204, no body       |

- **Upsert.** An organisation or person that does not exist is created. A project that does not exist is a 404.
- **Join sets are replaced.** `saveOrganisation`, `savePerson` and `saveProjectRelationship` delete and re-insert a record's owners, tags, sectors, supporting owners, connections, people and answers (a set, so repeated ids collapse). An answer's field comes from its option, not from the `fields` key.
- **Blank is null.** Every optional reference and date goes through `none()`, so `''` is stored as null.
- **Partial person save.** With `fields`, only those columns and join sets are written (plus `updatedAt`); names that are not writable person fields are ignored. For a person that does not exist yet, `fields` is ignored and the person is written in full.
- **Audit fields** (`createdAt`, `createdBy`, `updatedAt`) come from the browser, as on Firestore. An update never changes `createdAt` or `createdBy`.
- **Errors.** A reference to a missing organisation, staff member, tag or option is a 409 (Postgres 23503); a body that breaks its schema is a 400; a caller without the access is a 403.
- **Not accepted.** Derived values (`lastTouchpointAt`, `influenced`, `approvedRevenue`, the person activity dates) and a project's budget, status and dates.
- **In the store.** `saveOrganisation`, `savePerson` and `saveProjectRelationship` put the record the server returned into their list, not the one they sent. Tests: [`crmWrites.test.ts`](../functions/test/db/crmWrites.test.ts).

**Write sets** (`POST /crm/write-sets`, [`writes/activity.ts`](../functions/src/db/writes/activity.ts), `commitWriteSet`). The body is the `CrmWriteSet` the planners return: `touchpoints`, `deleteTouchpointIds`, `actions`, `deleteActionIds`. The schema caps the records (saves plus deletes) at 200 and strips unknown keys, so derived fields (`hasOpenActions`, `open`, `completedOnTime`, `touchpointSubject`, scope and answer-id fields) are ignored if sent. Access is any of `touchpoints` `create`, `touchpoints` `edit`, matching the UI's gate, so a view-only user gets a 403. One transaction, in this order: delete the listed actions; upsert each touchpoint and replace its people, staff, projects (`discussed` and `shown` flags), tags and answers; upsert each action and replace its people; delete the listed touchpoints (the foreign keys cascade their join rows and actions). A touchpoint or action in the set replaces the stored one. Any failure, such as an action naming an unknown person (409), writes nothing. `completedAt`, `createdAt` and `updatedAt` are stored as sent; an unsent `updatedAt` is `createdAt`. Blank `typeId`, `createdBy`, `touchpointId` and an action's `organisationId` become null; `action.organisation_id` is nullable, so a stand-alone action without an organisation is saved, read back without `organisationId`, and scoped by its people's units only. The route answers 204, and `apiSend` reads the empty body as `{}`. Tests: [`activityWrites.test.ts`](../functions/test/db/activityWrites.test.ts).

**After a write set.** `applyWriteSet` in the store passes the set to `noteWriteSet`, which returns the id of every person in the set's touchpoints and actions, before the change (from the cached prior records) and after. The store then calls `refreshPeople(ids)`, which re-reads them with `GET /crm/people?ids=` (at most 500 per request) and upserts them, so a person's last-touched date and next step update without a reload. A newer refresh of a person wins over an older, slower one. A failed refresh logs and shows a toast, and the save still counts as done.

**Derived state in the store.** `orgIndex` (built by `buildOrgIndex` in `utils/orgTree.ts`), `personLookup` and `projectLookup`.

**Who reads which arrays.** All through `storeToRefs(useCrmStore())`.

| Composable                                                                                                                     | Reads                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`usePersonList`](../src/composables/usePersonList.ts)                                                                         | `people`, `orgIndex`                                                                                                                                                                                                                    |
| [`usePersonDetail`](../src/composables/usePersonDetail.ts)                                                                     | `people`, `personLookup`, `orgIndex`, `isLoaded`                                                                                                                                                                                        |
| [`useActionList`](../src/composables/useActionList.ts)                                                                         | `orgIndex`, `isLoaded`. Its rows come from `POST /crm/lists/actions` and its counts from `ownActionCounts`, through the `crmActivity` store.                                                                                            |
| [`useActionForm`](../src/composables/useActionForm.ts)                                                                         | `people`, `orgIndex`. The action and its touchpoint come from the `crmActivity` store.                                                                                                                                                  |
| [`useTouchpointList`](../src/composables/useTouchpointList.ts)                                                                 | `orgIndex`, `personLookup`, `projectLookup` (chip labels). Its rows come from `POST /crm/lists/touchpoints` through the `crmActivity` store.                                                                                            |
| [`useTouchpointForm`](../src/composables/useTouchpointForm.ts)                                                                 | `people`, `personLookup`, `orgIndex`, `projects`. The edited touchpoint and its actions come from the `crmActivity` store.                                                                                                              |
| [`useTouchpointView`](../src/composables/useTouchpointView.ts)                                                                 | `personLookup`, `projectLookup`, `orgIndex`. The touchpoint comes from the `crmActivity` store.                                                                                                                                         |
| [`useOrganisationDetail`](../src/composables/useOrganisationDetail.ts)                                                         | `orgIndex`, `projects`, `isLoaded`, plus `useCrmRollupData`. Its activity counts come from `useUnitActivityCounts`.                                                                                                                     |
| [`useOrganisationTree`](../src/composables/useOrganisationTree.ts), `useOrganisationHeader`, `usePersonLabels`                 | `orgIndex`                                                                                                                                                                                                                              |
| [`useCrmRollupData`](../src/composables/useCrmRollupData.ts)                                                                   | `orgIndex`, `people`, `projects`                                                                                                                                                                                                        |
| [`useCrmInsights`](../src/composables/useCrmInsights.ts)                                                                       | Everything in `useCrmRollupData`, `isLoaded`. Its activity figures come from `POST /crm/insights/activity` and its overdue list from `fetchOverdueActions`, through [`useInsightsActivity`](../src/composables/useInsightsActivity.ts). |
| [`useCrmReminders`](../src/composables/useCrmReminders.ts)                                                                     | `people`, `isLoaded`. Its actions come from `listenOwnOverdueActions`.                                                                                                                                                                  |
| [`useCrmSearch`](../src/composables/useCrmSearch.ts)                                                                           | `people`, `projects`, `orgIndex`                                                                                                                                                                                                        |
| [`useCustomFieldAdmin`](../src/composables/useCustomFieldAdmin.ts)                                                             | `people`, `organisations`, `projects` (counts answers per field in memory), plus `countFieldUsage` for touchpoints.                                                                                                                     |
| [`useProjects`](../src/composables/useProjects.ts), [`useProjectRelationships`](../src/composables/useProjectRelationships.ts) | `personLookup`                                                                                                                                                                                                                          |

No page reads the activity arrays now. `TouchpointsView` loads its page's actions with `useTouchpointActions`, and `ActionListItem` shows `touchpointSubject` and opens the touchpoint through `touchpoint(id)`.

`useOrgUnitForm` reads `orgIndex` and writes through `saveOrganisation`. `usePersonForm`, `useProjectRelationshipForm` and `useTouchpointForm` write through the store's save methods.

### Postgres API: settings

Admin config lists and custom fields. Routes: [`functions/src/api/routes/settings.ts`](../functions/src/api/routes/settings.ts); bodies and keys: [`schemas/settings.ts`](../functions/src/api/schemas/settings.ts); reads: [`db/records/settings.ts`](../functions/src/db/records/settings.ts); writes: [`db/writes/settings.ts`](../functions/src/db/writes/settings.ts). `ApiDataProvider` overrides `getConfigList`, `saveConfigItem`, `archiveConfigItem`, `reorderConfigList`, `getCustomFields`, `saveCustomField` and `deleteCustomField`; `configLists.store` is unchanged.

The Projects pages read config lists and custom fields, so `projects` `view` is accepted on the two reads. Those pages load the CRM store, and the project detail's relationships section shows, only with `crm` `view`. The seed has a staff member with Projects access alone (`st_11`, `jerry@agency.com`, `perm_projects_only`), which the settings tests use to check this. Known gap: the custom field admin still loads the CRM store, so an admin without `crm` `view` sees a failed load there. Its usage count is not gated, because it adds the in-memory CRM records to the server's touchpoint count.

| Route                                          | Access (any one)                                                      | Body                        | Answers                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------- |
| `GET /settings/config-lists/:key`              | `crm` `view`, `touchpoints` `view`, `admin` `view`, `projects` `view` | none                        | `{ items: ConfigItem[] }` by `order`, then id              |
| `GET /settings/custom-fields`                  | same                                                                  | none                        | `{ fields: CustomFieldDefinition[] }`, each with `options` |
| `PUT /settings/config-lists/:key/order`        | `admin` `manage_config`                                               | `{ orderedIds }`            | `{ items }`                                                |
| `PUT /settings/config-lists/:key/:id`          | `admin` `manage_config`                                               | `{ item }`                  | `{ item }`                                                 |
| `POST /settings/config-lists/:key/:id/archive` | `admin` `manage_config`                                               | `{ archived }`              | `{ item }`                                                 |
| `PUT /settings/custom-fields/:id`              | `admin` `manage_config`                                               | `{ field }` (settings only) | `{ field }` with its options                               |
| `DELETE /settings/custom-fields/:id`           | `admin` `manage_config`                                               | none                        | `{ deleted: id }`                                          |

- **Keys.** `:key` is a system list (`touchpointTypes`, `relationshipLevels`, `importanceLevels`, `playbookSections`, `tagGroups`, `tags`) or `cf_<fieldId>` (`^cf_[w-]+$`); anything else is a 400. System items are `config_item` rows with that `list`; `cf_<fieldId>` addresses the field's rows in `custom_field_option`, as `customFieldIdOf` does on Firestore.
- **Route order.** The `/order` route is registered before `/:key/:id`, so `order` is never read as an item id.
- **Saves.** An item is an upsert in one transaction. An id that already belongs to another list, or an option for a field that does not exist, is a 409. The id in the body must equal the id in the path (400). Archiving or reordering an item the list does not hold is a 404 (archive) or a no-op (reorder, which numbers the listed ids 1, 2, 3 and leaves the rest).
- **Custom fields.** `PUT` keeps the stored options whatever the body holds (options are edited through the `cf_` list). `DELETE` removes the field, and the foreign keys cascade its options and every `*_field_answer` row for them.
- **Not stored.** `ConfigItem.category` has no column (no list uses categories today), so it is accepted and dropped.
- **Queries.** `config_item` by `list` and `order` and `custom_field_option` by `field_id` are index-tested. Tests: [`settings.test.ts`](../functions/test/db/settings.test.ts).

### Direct activity queries

[`services/crmActivity.service.ts`](../src/services/crmActivity.service.ts) reads touchpoints and actions through the Postgres API (`apiGet`). Each function keeps its name and signature from the Firestore version. The shared types and caps (`TimelineSubject`, `TimelineCursor`, `OWN_OVERDUE_CAP`, `INSIGHTS_OVERDUE_CAP`) live in [`utils/crmActivity.ts`](../src/utils/crmActivity.ts) and are re-exported by the service. The routes and queries are in [Postgres API: activity](#postgres-api-activity).

| Function                                          | Route                                                                                                                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fetchTimelinePage(subject, { pageSize, after })` | `GET /crm/activity/timeline` with `kind`, `id`, `includeSubUnits` (units), `pageSize`, and `afterDate` + `afterId` for the next page.                                                                                                 |
| `countTimeline(subject, range?)`                  | `GET /crm/activity/timeline/count`, with `from` and `to` when a range is given.                                                                                                                                                       |
| `fetchTouchpoint(id)`, `fetchAction(id)`          | `GET /crm/activity/touchpoints/:id`, `GET /crm/activity/actions/:id`. A 404 reads as `undefined`.                                                                                                                                     |
| `fetchActionsForTouchpoints(ids)`                 | `GET /crm/activity/actions?touchpointIds=` with up to 500 comma-separated ids per request.                                                                                                                                            |
| `countOpenOverdueActions(scope, today)`           | `GET /crm/activity/overdue/count` with `unitId`, `includeSubUnits`, `today`.                                                                                                                                                          |
| `fetchOverdueActions(today, scope?)`              | `GET /crm/activity/overdue` with `today` and, when given, the unit scope. `{ items, total }`: at most 101 rows (`INSIGHTS_OVERDUE_CAP` + 1) and the count of all.                                                                     |
| `listenOwnOverdueActions(staffId, today, …)`      | A poll of `GET /crm/activity/mine/overdue?today=`: now, every five minutes, and on window `focus` or `visibilitychange` to visible. Unsubscribing clears the timer and listeners and drops a reply in flight. Errors go to `onError`. |
| `countOwnOpenActions(staffId)`                    | `GET /crm/activity/mine/counts?today=` (the browser's date), `open`.                                                                                                                                                                  |
| `countOwnOverdueActions(staffId, today)`          | `GET /crm/activity/mine/counts?today=`, `overdue`.                                                                                                                                                                                    |
| `countFieldUsage(fieldId)`                        | `GET /crm/activity/field-usage/:fieldId`: `{ records, multiValued }`.                                                                                                                                                                 |

The `mine` routes answer for the signed-in caller's staff id. The `staffId` argument is not sent.

**`crmActivity` store** ([`crmActivity.store.ts`](../src/stores/crmActivity.store.ts)) wraps these with the [activity cache](#8-caching): `timelinePage`, `timelineTotal`, `timelineCount`, `overdueActionCount`, `ownActionCounts` (the two counts above), `touchpointsPage` and `actionsPage` (the [list routes](#postgres-api-lists)), `touchpoint`, `action`, `actionsFor` (queries only the touchpoints not cached), `noteWriteSet` and `clear`. The two list methods also put each returned row into the touchpoint or action cache. Its `revision` counter bumps on every local write, and the readers below reload when it does.

| Reader                                                                                                           | Uses                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TouchpointTimeline` (person and organisation pages), through [`useTimeline`](../src/composables/useTimeline.ts) | One cursor page at a time (`AppPagination` cursor mode), with `timelineTotal` for "of N". No cache version is passed. A local save reloads from the first page. The organisation page's sub-units toggle sends `includeSubUnits`.                                                                                                                                                                                                                                                                                                |
| [`useTouchpointActions`](../src/composables/useTouchpointActions.ts)                                             | One `actionsFor` call for every touchpoint on the timeline page or the Touchpoints list page, or for the one in the view modal.                                                                                                                                                                                                                                                                                                                                                                                                  |
| [`useActivityRecord`](../src/composables/useActivityRecord.ts)                                                   | `touchpoint(id)` for the view modal and for the action form's linked touchpoint.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `useTouchpointForm`, `useActionForm`                                                                             | `touchpoint(id)` with `actionsFor([id])`, or `action(id)`, when an edit opens. A missing touchpoint closes the form with a toast. A load from an earlier opening is ignored, and an edit can't save until its record has loaded.                                                                                                                                                                                                                                                                                                 |
| [`useUnitActivityCounts`](../src/composables/useUnitActivityCounts.ts)                                           | `timelineCount` for the period and `overdueActionCount` for today, passed to `computeOrgRollup` as `opts.activity`. They show as a dash until loaded.                                                                                                                                                                                                                                                                                                                                                                            |
| `useCrmReminders`                                                                                                | `listenOwnOverdueActions` (a poll) while CRM access is on. It restarts when the date changes (checked each minute), and stops on unmount and in an `onBeforeSignOut` hook. A failed read shows a toast.                                                                                                                                                                                                                                                                                                                          |
| [`useInsightsActivity`](../src/composables/useInsightsActivity.ts) (for `useCrmInsights`)                        | `fetchInsightsActivity` (`POST /crm/insights/activity`) for the filters and period, and `fetchOverdueActions` for today and the unit scope. Each result is cached in memory for five minutes, keyed by the whole request, and missed once `revision` changes (a local save). People filters narrow the overdue rows in the browser (`scopeActions`), and the list shows at most 100. The total is the `count()`, or the kept rows under people filters. A failed read shows a toast. A `truncated` result shows a warning toast. |
| `useCustomFieldAdmin`                                                                                            | `usageOf(fieldId)` adds `countFieldUsage` to the in-memory reference counts. It is async; a failed count shows a toast and rejects, so a field is never deleted on a failed check. `useFieldUsage` keeps one field's usage current for the admin list and the field modal.                                                                                                                                                                                                                                                       |
| `useTouchpointList`, `useActionList`, through [`useListPages`](../src/composables/useListPages.ts)               | `touchpointsPage` or `actionsPage`, one cursor page at a time (`AppPagination` cursor mode, `createCursorStack`). A filter change (after a 250 ms pause) or a local save reloads from the first page. The filters stay in the URL; the page number does not. `useActionList` also shows `ownActionCounts` as the "My actions" badge and the overdue note.                                                                                                                                                                        |

## 5. How the CRM writes

Writes go through three layers: the store, `crm.service`, and the data provider.

1. **Store** ([`crm.store.ts`](../src/stores/crm.store.ts)): `saveOrganisation`, `savePerson`, `saveTouchpoint`, `deleteTouchpoint`, `saveAction`, `setActionDone`, `deleteAction`, `saveProjectRelationship`. Each builds a `CrmContext` (an `ActivityReader`, which is the `crmActivity` store, the people lookup, the signed-in staff ID, a clock and an ID generator), calls the service, then patches its own arrays and calls `useCrmActivityStore().noteWriteSet(set)`. A failed write shows a toast and returns `{ ok: false }`.
2. **Service** ([`crm.service.ts`](../src/services/crm.service.ts)): orchestration. It reads what the planners need through the context's `ActivityReader` (`prev` from `touchpoint(id)` or `action(id)`, and the touchpoint's stored actions from `actionsFor([id])`), calls the planners, then the provider.
3. **Provider** (`ApiDataProvider`): sends organisation, person, project-relationship saves and write sets (`POST /crm/write-sets`) to the API.

**Planners and batches.** The planners are in [`utils/crmWrites.ts`](../src/utils/crmWrites.ts). Each returns a `CrmWriteSet`: `touchpoints`, `deleteTouchpointIds`, `actions`, and `deleteActionIds`. They take only what they need: `planTouchpointSave({ prev?, next, existingActions, actionDrafts?, changedBy, now, newId })`, `planTouchpointDelete({ prev, existingActions })`, `planActionSave({ prev?, next, now })` and `planActionDelete({ prev })`. A touchpoint edit with drafts deletes only the stored actions of that touchpoint that the drafts dropped. Without drafts it re-links the stored actions whose unit or people no longer match.

| Service method                    | Planner                   | Commit                                                 |
| --------------------------------- | ------------------------- | ------------------------------------------------------ |
| `saveTouchpoint`                  | `planTouchpointSave`      | `commitCrmWriteSet`                                    |
| `deleteTouchpoint`                | `planTouchpointDelete`    | `commitCrmWriteSet`                                    |
| `saveAction`                      | `planActionSave`          | `commitCrmWriteSet`                                    |
| `deleteAction`                    | `planActionDelete`        | `commitCrmWriteSet`                                    |
| `savePersonRecord`                | none (stamps `updatedAt`) | `savePerson` (new) or `updatePerson` (edit)            |
| `saveOrganisationRecord`          | none                      | `addOrganisation` (new) or `updateOrganisation` (edit) |
| (store) `saveProjectRelationship` | none                      | `updateProjectRelationship`                            |

`commitCrmWriteSet` sends the set to the API (`POST /crm/write-sets`), which writes it in one Postgres transaction. See [Postgres API writes](#postgres-api-writes).

IDs use the `act` prefix for actions.

---

## 6. Cloud Functions

The `functions/` package is the `crm` Functions codebase (2nd gen, `nodejs24` runtime). [`functions/src/index.ts`](../functions/src/index.ts) exports one Function, `api`, an HTTPS `onRequest` handler for the routes described in [How the CRM reads](#4-how-the-crm-reads) and [How the CRM writes](#5-how-the-crm-writes). There are no Firestore triggers, background jobs, callables or recompute helpers: the derived values are computed in the Postgres queries.

**One request.** [`handleApiRequest`](../functions/src/api/index.ts) finds the route by method and path (404 `Not found.` if none), then in order: `authorise` with the route's access, validate the body with Zod, run the route.

| Status | When                                                                                                                                                  |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200    | The route's answer as JSON.                                                                                                                           |
| 204    | The route answered nothing (`POST /crm/write-sets`).                                                                                                  |
| 400    | A body or query that breaks its Zod schema, or an id in the body that differs from the path (`ApiError`).                                             |
| 401    | No `Authorization: Bearer` token, or Firebase rejects it.                                                                                             |
| 403    | The token's user is not on the `staff` table (matched by `auth_uid`, or by email the first time), or holds none of the route's page and action pairs. |
| 404    | No such route, or the record in the path does not exist.                                                                                              |
| 409    | Postgres rejects the write with a foreign-key (23503) or unique (23505) breach.                                                                       |
| 500    | Anything else, logged with `logger.error`.                                                                                                            |

**Who may call.** [`authorise`](../functions/src/api/access.ts) verifies the ID token with the Firebase Admin SDK, finds the `staff` row by `auth_uid` (or, if none matches, by case-insensitive email), loads that staff member's `staff_permission` and `permission` rows, and passes when any one of the route's `[PermissionId, action]` pairs passes `canAccess` ([`utils/permissions.ts`](../src/utils/permissions.ts), the rule the browser's router uses). It then stores the `auth_uid` on the staff row if it differs. The route handler gets the caller's `staffId`: `mine` routes and the Actions list's `mine` filter use it, never an id sent by the browser.

**Connection.** `DATABASE_URL` is read from the Function's environment: `functions/.env.local` for the emulator, `functions/.env.<projectId>` for a deploy. Each Function instance opens one pool of at most five connections, with TLS, on its first request ([`db/client.ts`](../functions/src/db/client.ts)). `FUNCTIONS_REGION` sets the region (default `us-central1`; the app's `VITE_FUNCTIONS_REGION` must match). [`config.ts`](../functions/src/config.ts) still reads `CRM_DATABASE_ID` for the Admin Firestore handle in [`admin.ts`](../functions/src/admin.ts); no route uses that handle, and `admin.ts` is imported only to initialise the Admin SDK for token checks.

**Tests and tools.** `functions/test/db/` holds the Postgres tests, which `npm --prefix functions run test:db` runs on PGlite. `npm run db:migrate`, `db:seed`, `db:generate` and `db:check` are in [README.md](../README.md#cloud-functions-and-postgres).

### Routes and access

Every route in [`functions/src/api/routes/`](../functions/src/api/routes/) and the access it needs. A caller passes when they hold **any one** of the listed page and action pairs; an admin passes every pair. Details are in the sections linked.

| Route                                          | Access (any one)                                                      | Section                            |
| ---------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------- |
| `GET /crm/organisations`                       | `crm` `view`, `touchpoints` `view`                                    | [Reads](#postgres-api-reads)       |
| `GET /crm/organisations/:id`                   | same                                                                  | [Reads](#postgres-api-reads)       |
| `GET /crm/people`                              | same                                                                  | [Reads](#postgres-api-reads)       |
| `GET /crm/people/:id`                          | same                                                                  | [Reads](#postgres-api-reads)       |
| `GET /crm/projects`                            | same                                                                  | [Reads](#postgres-api-reads)       |
| `GET /crm/projects/:id`                        | same                                                                  | [Reads](#postgres-api-reads)       |
| `PUT /crm/organisations/:id`                   | `crm` `edit_organisation`, `crm` `create_organisation`                | [Writes](#postgres-api-writes)     |
| `PUT /crm/people/:id`                          | `crm` `manage_contacts`, `crm` `edit_organisation`                    | [Writes](#postgres-api-writes)     |
| `PUT /crm/projects/:id/relationship`           | `crm` `edit_organisation`, `crm` `create_organisation`                | [Writes](#postgres-api-writes)     |
| `POST /crm/write-sets`                         | `touchpoints` `create`, `touchpoints` `edit`                          | [Writes](#postgres-api-writes)     |
| `GET /crm/activity/timeline`                   | `crm` `view`, `touchpoints` `view`                                    | [Activity](#postgres-api-activity) |
| `GET /crm/activity/timeline/count`             | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/touchpoints/:id`            | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/actions/:id`                | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/actions`                    | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/overdue/count`              | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/overdue`                    | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/mine/overdue`               | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/mine/counts`                | same                                                                  | [Activity](#postgres-api-activity) |
| `GET /crm/activity/field-usage/:fieldId`       | same, or `admin` `manage_config`                                      | [Activity](#postgres-api-activity) |
| `POST /crm/lists/touchpoints`                  | `touchpoints` `view`                                                  | [Lists](#postgres-api-lists)       |
| `POST /crm/lists/actions`                      | `touchpoints` `view`                                                  | [Lists](#postgres-api-lists)       |
| `POST /crm/insights/activity`                  | `crm` `view`                                                          | [Insights](#postgres-api-insights) |
| `GET /settings/config-lists/:key`              | `crm` `view`, `touchpoints` `view`, `admin` `view`, `projects` `view` | [Settings](#postgres-api-settings) |
| `GET /settings/custom-fields`                  | same                                                                  | [Settings](#postgres-api-settings) |
| `PUT /settings/config-lists/:key/order`        | `admin` `manage_config`                                               | [Settings](#postgres-api-settings) |
| `PUT /settings/config-lists/:key/:id`          | same                                                                  | [Settings](#postgres-api-settings) |
| `POST /settings/config-lists/:key/:id/archive` | same                                                                  | [Settings](#postgres-api-settings) |
| `PUT /settings/custom-fields/:id`              | same                                                                  | [Settings](#postgres-api-settings) |
| `DELETE /settings/custom-fields/:id`           | same                                                                  | [Settings](#postgres-api-settings) |
| `POST /dev/seed`                               | `admin` `view`; answers 404 unless `FUNCTIONS_EMULATOR` is `true`     | [Seeding](#seeding)                |

The browser's router applies `canAccess` to each page, so a staff member without access is turned away before any request; the API refuses the same request with a 403 if one is sent anyway.

### Seeding

`POST /dev/seed` ([`routes/dev.ts`](../functions/src/api/routes/dev.ts)) runs `seedSample` ([`db/seed.ts`](../functions/src/db/seed.ts)): in one transaction it empties every table and inserts the sample data from `src/data/`, and answers `{ seeded }` with the row count per table. Only the Maintenance reseed in the dev overlay calls it (`seedSampleData({ wipe: true, postgres: true })`), and only against the emulators. It wipes Firestore first and then seeds Firestore as well. `npm run db:seed` runs the same `seedSample` against `DATABASE_URL`.

---

## 7. Indexes

[`firestore.indexes.json`](../firestore.indexes.json) holds no CRM indexes: every CRM query runs in Postgres, and the file keeps only the field overrides the other modules need. The Postgres indexes are declared with each table in [`schema.ts`](../functions/src/db/schema.ts) and listed in [postgres-data-model.md](postgres-data-model.md); the hot queries have an `expectIndexScan` test, and `npm run db:check` times them on the real database.

`firebase deploy --only firestore:indexes` may offer to delete indexes in the project that are not in this file. For the retired CRM indexes and the `backgroundJobs` TTL policy, answer yes.

---

## 8. Caching

**Pinia stores.** `crm.store` and `configLists.store` hold their data in memory, read through the API. `crm.store`'s `organisations`, `people` and `projects` are read once per session (see [How the CRM reads](#4-how-the-crm-reads)) and again on `reload()`. It holds no activity. `configLists.store` is loaded once per session until `refresh()`. A page reload reads both again.

**Activity cache.** The `crmActivity` store keeps seven caches made by `createActivityCache` ([`utils/activityCache.ts`](../src/utils/activityCache.ts)), in memory for the session: timeline pages (`timeline:<kind>:<id>:<subUnits>:<pageSize>:<pageIndex>`), counts (`count:<kind>:<id>:<subUnits>:…`, `overdue:unit:<id>:<subUnits>:<today>`, and `own:<staffId>:open` / `own:<staffId>:overdue:<today>`), touchpoints, actions, each touchpoint's action list, and Touchpoints and Actions list pages (keyed by the whole request, cursor included; no version).

- An entry expires after five minutes (`ACTIVITY_CACHE_TTL_MS`). Pages and counts can be stored with a version and miss once the caller's version differs; no caller passes one now.
- `noteWriteSet` runs after each of this browser's commits. It replaces or deletes the cached touchpoints and actions, patches the cached action lists, drops the pages and counts of every person the set touches (before and after the write), and drops every unit page and count. It also drops the `own:` counts and every list page. It then bumps `revision`.
- A timeline keeps its page start cursors in `createCursorStack` ([`utils/cursorStack.ts`](../src/utils/cursorStack.ts)). A reload after a write starts again from the first page.
- A page reload empties it.

**Insights cache.** `useInsightsActivity` keeps two more caches made by `createActivityCache`, module-level for the session: Insights activity results and overdue reads, keyed by the whole request, with the `crmActivity` store's `revision` as the version, so a local save misses them. They expire after five minutes like the rest.

**Firestore's persistent cache.** [`lib/firebase.ts`](../src/lib/firebase.ts) creates `db` with `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: CACHE_SIZE_UNLIMITED }) }, databaseId)`. The CRM no longer reads Firestore, so it fills this cache only through the modules that still do.

- The cache is IndexedDB. `CACHE_SIZE_UNLIMITED` turns off the SDK's garbage collection, so cached documents are never evicted.
- `persistentMultipleTabManager()` shares one cache between all open tabs.
- Every Firestore read and listener in the app fills it. A plain `getDocs` or `getDoc` still asks the server first, and is answered from the cache only when the server can't be reached.
- Under the emulators the database id is omitted, so `db` uses `(default)`. Otherwise it is `firestoreDatabaseId` from `firebase-applet-config.json`.
- `initializeFirestore` can run only once per app and database. A `globalThis` flag (`__agencyosFirestoreInitialized`) makes a hot-reloaded module call `getFirestore` instead. `connectFirestoreEmulator` stays behind the existing `__agencyosEmulatorsConnected` flag.
- Where IndexedDB can't be opened (some private browsing modes), the SDK logs a warning and falls back to a memory cache.

**Cleared on sign-out.** `logout()` in [`auth.store.ts`](../src/stores/auth.store.ts) runs in this order:

1. The before-sign-out hooks registered with `onBeforeSignOut` (`useCrmReminders` closes its listeners there). A hook that throws is logged and the rest still run.
2. `logOut()`.
3. `clearLocalCache()` from `lib/firebase.ts`, which removes every `crm-ref-complete:*` key from `localStorage`, then calls `terminate(db)` and `clearIndexedDbPersistence(db)`. It is raced against a 3-second timeout (`CACHE_CLEAR_TIMEOUT_MS`), because another tab that is frozen can block the IndexedDB delete. A failed clear, or the timeout, is logged with `logger.error`, and the sign-out still completes.
4. It resets the session state and calls `window.location.reload()`, because a terminated `db` can't be used again.

- Only `logout()` clears the cache. The auth listener's own sign-outs (no email, no staff record, an archived account) call `logOut()` directly and leave it in place.
- Deleting the database terminates the Firestore organisation in any other open tab. Each tab tracks whether it has had a signed-in staff member. When its auth listener then reports no user, it calls `window.location.reload()` and starts again with a fresh organisation, and the router sends it to the login page. A tab that has never had a member doesn't reload, so the first `null` at start-up and the listener's own refusals keep their error banner. `logout()` clears the flag before `logOut()`, so the signing-out tab reloads only after `clearLocalCache()` has finished or timed out.

**Completeness markers.** `clearLocalCache()` still removes any `crm-ref-complete:*` keys from `localStorage`. The Firestore reference sync that set them is gone, and keys it left behind are harmless.

---

## 9. Keeping this current

This file describes the code as built, not the plan. Any change that adds or alters one of these things must update this file in the same commit:

- a table, a column or a stored field
- the owner of a computed field
- an index
- a route, or the access it needs
- a query path (what the CRM reads, or how)
- the Function, its configuration or the seed
- a cache

Check each name here against the code when you edit it. The plan and spec say what is coming. This file says what is true now.
