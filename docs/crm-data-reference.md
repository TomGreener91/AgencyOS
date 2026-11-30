# CRM Data Reference

This file describes how CRM data is stored, read, written and cached **in the code as it is today**. It is not a plan. The design for where the CRM is heading is in [the data-at-scale design](superpowers/specs/2026-11-30-crm-data-at-scale-design.md). Do not describe planned features here as if they exist.

It is written for the project's lead developer and for coding agents. Paths are relative to the repo root, and the links resolve from this file.

---

## 1. Overview

- The CRM keeps its data in Cloud Firestore. All access goes through `dataService`, which wraps [`FirebaseDataProvider`](../src/services/firebase.service.ts).
- Seven collections hold the CRM records: `clients` (organisation units), `stakeholders` (people), `engagements` (touchpoints), `actions`, `levelHistory`, `projects` and the quote versions under projects.
- The CRM loads **every** one of those collections whole into one Pinia store, [`crm.store.ts`](../src/stores/crm.store.ts), and filters, sorts and rolls up in the browser.
- Config lists and custom fields (tags, touchpoint types, level names and so on) are loaded whole by a second store, `configLists.store.ts`.
- The `functions/` package (the `crm` Functions codebase) is built and wired to the emulators, but it exports no Functions yet. It holds the server [recompute helpers](#recompute-helpers) for the derived fields and digests, but nothing calls them yet. See [Cloud Functions](#6-cloud-functions).
- `firestore.indexes.json` defines composite indexes and field overrides. The recompute helpers' queries use them, but nothing calls those helpers yet, so no running read does. See [Indexes](#7-indexes).
- There is no cache outside the browser's memory.
- Two person fields (`lastTouchpointAt`, `nextStepDueAt`) are stored on the person, but the client no longer writes them. The browser computes them and patches only its in-memory copy. `recomputePeople` can recompute the stored values, but nothing calls it yet. See [Field ownership](#3-field-ownership).

---

## 2. Collections

"Loaded whole" means the CRM store reads the entire collection on every refresh.

### CRM collections

| Firestore path                                                    | Type and file                                                                                                                                              | Purpose and key fields                                                                                                                                                                                                                                                                                         | Written by                                                                                                                                                                                                                                                                                                             | Loaded whole by the CRM                                                                       |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `clients/{clientId}`                                              | `Client` in [`types/index.ts`](../src/types/index.ts)                                                                                                      | An organisation unit. The tree is built from `parentId`. Key fields: `name`, `parentId`, `relationship` (`external` or `internal`, set at the top level), `ownerIds`, `sectorId`, `regionId`, `tagIds`, `fields` (custom field answers), `links`, `relationshipLevel`, `importanceLevel`, `archived`.          | `addClient`, `updateClient` (from `crmService.saveClientRecord`). Update writes only the `CLIENT_FIELDS` allow-list. Both stamp `syncAt` (`serverTimestamp()`).                                                                                                                                                        | Yes. `getClients()`                                                                           |
| `stakeholders/{stakeholderId}`                                    | `Stakeholder` in [`types/crm.ts`](../src/types/crm.ts)                                                                                                     | A person. Key fields: `fullName`, `clientId` (their unit), `isMainContact`, `ownerId`, `supportingOwnerIds`, `cadence`, `tagIds`, `fields`, `connections`, `playbook`, `links`, `roleHistory`, `relationshipLevel`, `importanceLevel`, `lastTouchpointAt`, `nextStepDueAt`, `archived`.                        | Create: `saveStakeholder`. Profile edit: `updateStakeholder` (the `STAKEHOLDER_PROFILE_FIELDS` allow-list). Activity fields (`lastTouchpointAt`, `nextStepDueAt`) are not written by the client. `syncAt` is stamped on every write (`serverTimestamp()`). All via `crmService.saveStakeholderRecord` or the planners. | Yes. `getStakeholders()`                                                                      |
| `engagements/{engagementId}`                                      | `Engagement` in [`types/index.ts`](../src/types/index.ts)                                                                                                  | A touchpoint. Key fields: `clientId`, `date`, `subject`, `notes`, `typeId`, `stakeholderIds`, `internalAttendeeIds`, `externalAttendeeNames`, `projectIds`, `shownProjectIds`, `tagIds`, `fields`, `links`, `alertAcknowledged`.                                                                               | `commitCrmWriteSet` (set and delete), planned by `crmService.saveTouchpoint` and `deleteTouchpoint`. The `addEngagement` provider method also exists.                                                                                                                                                                  | Yes. `getAllEngagements()`. (`getEngagementsByClient` exists but the CRM does not use it.)    |
| `actions/{actionId}`                                              | `ActionItem` in [`types/crm.ts`](../src/types/crm.ts)                                                                                                      | A follow-up task. Key fields: `text`, `dueDate`, `ownerId`, `completedAt`, `touchpointId`, `clientId`, `stakeholderIds`, `createdAt`, `createdBy`, `updatedAt`. An action with a `touchpointId` is deleted with its touchpoint.                                                                                | `commitCrmWriteSet` (set and delete), planned by `crmService.saveTouchpoint`, `deleteTouchpoint`, `saveAction` and `deleteAction`.                                                                                                                                                                                     | Yes. `getActions()`                                                                           |
| `levelHistory/{entryId}`                                          | `LevelHistoryEntry` in [`types/crm.ts`](../src/types/crm.ts)                                                                                               | An append-only record of a relationship or importance level change. Key fields: `subjectType` (`stakeholder` or `organisation`), `subjectId`, `level` (`relationship` or `importance`), `from`, `to`, `changedAt`, `changedBy`.                                                                                | `commitCrmWriteSet`, called from `crmService.recordLevelHistory` after a person or organisation save. Entries are built by `planLevelHistory` in [`utils/levels.ts`](../src/utils/levels.ts).                                                                                                                          | Yes. `getLevelHistory()`                                                                      |
| `projects/{projectId}`                                            | `Project` in [`types/index.ts`](../src/types/index.ts)                                                                                                     | An agency project, also the CRM pipeline. Delivery fields (`status`, `startDate`, `dueDate`, `estimatedBudgetValue`, `defaultUpliftMultiplier`) belong to project management. The CRM owns the relationship fields: `stakeholderIds`, `involvedAt`, `strategicValue`, `leadStaffId`, `tagIds`, `fields`.       | CRM edits: `updateProjectRelationship` (the `PROJECT_RELATIONSHIP_FIELDS` allow-list). Project management: `addProject`, `updateProject`, `updateProjectStatus`, `approveQuoteAndActivateProject`. Every write to the project document stamps `syncAt` (`serverTimestamp()`).                                          | Yes. `getProjects()`                                                                          |
| `projects/{projectId}/quotes/{quoteGroupId}/versions/{versionId}` | `Quote` in [`types/index.ts`](../src/types/index.ts)                                                                                                       | One version of a quote. The `quotes/{quoteGroupId}` parent document only holds `{ id, projectId }`. Key fields: `projectId`, `quoteGroupId`, `version`, `status` (`Draft`, `Sent`, `Approved`, `Rejected`), `items`, `percentageItems`, `expenses`, `config`.                                                  | `addQuote` (also creates the group header), `updateQuote`, `approveQuoteAndActivateProject`. Not written by CRM code.                                                                                                                                                                                                  | Yes. `getQuotesByProject('all')` is a collection-group read on `versions`. Used for roll-ups. |
| `crmDigests/{kind}_{YYYY-MM-DD}`                                  | No app type. Rows are built by `touchpointDigestRow`, `actionDigestRow` and `levelHistoryDigestRow` in [`utils/crmDerived.ts`](../src/utils/crmDerived.ts) | One document per kind (`touchpoints` by `date`, `actions` by `dueDate`, `levelHistory` by `changedAt`) and day. Fields: `kind`, `day`, `syncAt` (`serverTimestamp()`), and `rows`, a map from record id to its slim row.                                                                                       | `syncDigestRow` in [`functions/src/recompute.ts`](../functions/src/recompute.ts). Nothing calls it yet, so no document is written.                                                                                                                                                                                     | No. Nothing reads it.                                                                         |
| `configurations/master/{listKey}/{itemId}`                        | `ConfigItem` in [`types/config.ts`](../src/types/config.ts)                                                                                                | An admin-managed config list item. `{listKey}` is a system list (`touchpointTypes`, `relationshipLevels`, `importanceLevels`, `playbookSections`, `tagGroups`, `tags`) or a custom field's values, stored under `cf_{fieldId}`. Key fields: `name`, `order`, `archived`, `color`, `icon`, `parentId`, `attrs`. | `saveConfigItem`, `archiveConfigItem`, `reorderConfigList`, and `deleteCustomField` (removes the `cf_` values).                                                                                                                                                                                                        | Yes, by `configLists.store`, not `crm.store`. `getConfigList(key)` per list.                  |
| `configurations/master/customFields/{fieldId}`                    | `CustomFieldDefinition` in [`types/config.ts`](../src/types/config.ts)                                                                                     | A custom field definition. Key fields: `name`, `kind` (`single` or `multi`), `appliesTo` (`stakeholder`, `organisation`, `project`, `touchpoint`), `required`, `filterable`, `showOnCards`, `reportable`, `inheritInTree`, `order`, `archived`.                                                                | `saveCustomField`, `deleteCustomField`.                                                                                                                                                                                                                                                                                | Yes, by `configLists.store`. `getCustomFields()`                                              |

### Other collections

These are not part of the CRM. The first group is the `rootCollections` list in `wipeDatabase` in [`firebase.service.ts`](../src/services/firebase.service.ts), which is the app's own list of root collections.

| Path                                                             | Purpose                                                                                      |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `staff/{staffId}`                                                | Staff profiles. Sub-collections: `history` (rate and capacity), `leave`, `leaveAllowances`.  |
| `allocations/{id}`                                               | Resource allocation blocks (project, staff, hours, dates).                                   |
| `quoteTemplates/{id}`                                            | Reusable quote templates.                                                                    |
| `timesheets/{id}`                                                | Timesheet entries.                                                                           |
| `hardware/{id}`                                                  | Hardware inventory items.                                                                    |
| `projects/{projectId}/expenses/{id}`                             | Actual project expenses. Not a root collection, but under `projects`.                        |
| `uid_to_staff/{uid}`                                             | Maps a Firebase Auth UID to a staff ID. Written by `updateUidMapping`. Not in the wipe list. |
| `opportunities`                                                  | Listed in the wipe list only. No code reads or writes it now.                                |
| `projectExpenses`                                                | Listed in the wipe list only. Expenses now live under `projects/{projectId}/expenses`.       |
| `roles`, `sectors`, `regions`, `offices`, `teams`, `permissions` | Listed in the wipe list only. The live copies are under `configurations/master/{name}`.      |
| `leave`                                                          | Listed in the wipe list only. Leave now lives under `staff/{staffId}/leave`.                 |
| `rateCard`, `rate_card`                                          | Listed in the wipe list only. Legacy names for roles. No code reads or writes them.          |

The live non-CRM config collections are `configurations/master/{teams, regions, offices, sectors, roles, permissions}`. `clients.sectorId` and `clients.regionId` point at the sectors and regions.
---

## 3. Field ownership

A computed or denormalised field has one owner: the code that works out its value. Nothing else may write it.

| Field                          | Source of truth                                                                                        | Computed by                                                                                                                                                                                          | Written by                                                                                                           | Read by                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `stakeholder.lastTouchpointAt` | The latest `date` of any `engagements` document that lists the person in `stakeholderIds`.             | `deriveStakeholderActivity`, called by `refreshActivity`, both in [`utils/crmWrites.ts`](../src/utils/crmWrites.ts). The `plan*` functions run it in the browser, on the arrays the CRM store holds. | `commitCrmWriteSet` no longer writes this field. The browser patches it in memory only (`CrmWriteSet.stakeholders`). | `utils/cadence.ts`, `cover.ts`, `reminders.ts`, `orgRollups.ts`, `stakeholderFilters.ts`. |
| `stakeholder.nextStepDueAt`    | The earliest `dueDate` among the person's open actions (no `completedAt`, person in `stakeholderIds`). | The same functions as above.                                                                                                                                                                         | `commitCrmWriteSet` no longer writes this field. The browser patches it in memory only (`CrmWriteSet.stakeholders`). | The same as above.                                                                        |

How it stays in step:

- `refreshActivity` recomputes the two fields for each affected person. It keeps a person only when a value changed, so unchanged people are not written.
- The planners (`planTouchpointSave`, `planTouchpointDelete`, `planActionSave`, `planActionDelete`) still return the changed people in `CrmWriteSet.stakeholders`. The store applies them in memory for instant display. `commitCrmWriteSet` does not persist them.
- Profile saves never touch these fields. `STAKEHOLDER_PROFILE_FIELDS` leaves them out, and nothing in the client writes them. `stakeholderActivityUpdate` and `STAKEHOLDER_ACTIVITY_FIELDS` were removed.
- The values are only as correct as the arrays the browser held when it planned the write. A touchpoint or action written outside this path (seed data, the console, a stale tab) leaves them wrong until a later write refreshes that person.
- Until the triggers land in a later task, nothing recomputes `lastTouchpointAt` or `nextStepDueAt`. The browser still patches them in memory, so they are correct for the current session only and stale after a reload.
- The server [recompute helpers](#recompute-helpers) compute every trigger-owned field (`TRIGGER_OWNED_FIELDS` in [`utils/crmDerived.ts`](../src/utils/crmDerived.ts)) from source data: `scopeIds`, `unitIds`, `hasOpenActions`, `touchpointSubject`, the four person activity dates, the unit's `lastTouchpointAt`, `influenced` and `approvedRevenue`. They also set `action.open`. No trigger calls them yet, so today they write nothing.
- Fields the client writes: `action.open`, `engagement.answeredFieldIds`, `engagement.multiValuedFieldIds`, and `syncAt` (`serverTimestamp()`) on `clients`, `stakeholders` and `projects`. Readers map `syncAt` to epoch milliseconds with `syncAtMillis` ([`utils/referenceSync.ts`](../src/utils/referenceSync.ts)). `addProject` and `updateProject` pass the project through `withoutServerFields` ([`crmWriteOps.ts`](../src/services/crmWriteOps.ts)), which drops the trigger-owned fields and `syncAt`.
- Roll-ups for organisations (last touched, counts) are not stored. They are computed on read in `utils/orgRollups.ts`.

---

## 4. How the CRM reads

[`crm.store.ts`](../src/stores/crm.store.ts) is the only place CRM data is loaded.

**What it loads.** `refresh()` runs seven reads in parallel, plus `useConfigListsStore().ensureLoaded()`:

| Store ref      | Provider call               |
| -------------- | --------------------------- |
| `clients`      | `getClients()`              |
| `stakeholders` | `getStakeholders()`         |
| `engagements`  | `getAllEngagements()`       |
| `actions`      | `getActions()`              |
| `levelHistory` | `getLevelHistory()`         |
| `projects`     | `getProjects()`             |
| `quotes`       | `getQuotesByProject('all')` |

Each ref is replaced whole, then `isLoaded` is set. If any read fails, none of the refs change and a toast shows "Unable to load CRM data."

**When it loads.**

- `ensureLoaded()` is called by pages and composables when they mount. It returns at once if the data is loaded, not invalidated and under 60 seconds old (`STALE_AFTER_MS = 60_000`). Otherwise it calls `refresh()`. Callers that arrive while a load is running share one request (`loadPromise`).
- `invalidate()` sets a flag so the next `ensureLoaded()` reloads, even inside the 60 seconds. It is called when something outside the CRM changes projects or quotes: [`useProjectDetail.ts`](../src/composables/useProjectDetail.ts) (after project and quote edits) and [`ClientQuoteReviewView.vue`](../src/views/ClientQuoteReviewView.vue).
- After the CRM's own writes, the store patches its arrays in place (`upsert`, `applyWriteSet`). It does not reload. `useProjectCreate.ts` also prepends a new project to `crmStore.projects` directly.
- There is no live listener. Another user's changes appear only on the next reload.

**Derived state in the store.** `orgIndex` (built by `buildOrgIndex` in `utils/orgTree.ts`), `stakeholderLookup`, `projectLookup`, `engagementLookup`, `actionLookup` and `actionsByTouchpoint`.

**Who reads which arrays.** All through `storeToRefs(useCrmStore())`.

| Composable                                                                                                                     | Reads                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| [`useStakeholderList`](../src/composables/useStakeholderList.ts)                                                               | `stakeholders`, `orgIndex`                                                                 |
| [`useStakeholderDetail`](../src/composables/useStakeholderDetail.ts)                                                           | `stakeholders`, `stakeholderLookup`, `orgIndex`                                            |
| [`useActionList`](../src/composables/useActionList.ts)                                                                         | `actions`, `engagementLookup`, `stakeholderLookup`, `stakeholders`, `orgIndex`             |
| [`useActionForm`](../src/composables/useActionForm.ts)                                                                         | `actionLookup`, `engagementLookup`, `stakeholders`, `orgIndex`                             |
| [`useTouchpointList`](../src/composables/useTouchpointList.ts)                                                                 | `engagements`, `actions`, `orgIndex`, `stakeholderLookup`, `projectLookup`                 |
| [`useTouchpointForm`](../src/composables/useTouchpointForm.ts)                                                                 | `stakeholders`, `stakeholderLookup`, `orgIndex`, `projects`, `engagementLookup`, `actions` |
| [`useTouchpointView`](../src/composables/useTouchpointView.ts)                                                                 | `engagementLookup`, `stakeholderLookup`, `projectLookup`, `orgIndex`                       |
| [`useOrganisationDetail`](../src/composables/useOrganisationDetail.ts)                                                         | `orgIndex`, `projects`, `quotes`                                                           |
| [`useOrganisationTree`](../src/composables/useOrganisationTree.ts), `useOrganisationHeader`, `useStakeholderLabels`            | `orgIndex`                                                                                 |
| [`useCrmRollupData`](../src/composables/useCrmRollupData.ts)                                                                   | `orgIndex`, `stakeholders`, `engagements`, `actions`, `projects`, `quotes`                 |
| [`useCrmInsights`](../src/composables/useCrmInsights.ts)                                                                       | `levelHistory`, plus everything in `useCrmRollupData`                                      |
| [`useCrmReminders`](../src/composables/useCrmReminders.ts)                                                                     | `stakeholders`, `actions`, `isLoaded`                                                      |
| [`useCrmSearch`](../src/composables/useCrmSearch.ts)                                                                           | `stakeholders`, `projects`, `orgIndex`                                                     |
| [`useCustomFieldAdmin`](../src/composables/useCustomFieldAdmin.ts)                                                             | `stakeholders`, `clients`, `projects`, `engagements` (counts answers per field)            |
| [`useProjects`](../src/composables/useProjects.ts), [`useProjectRelationships`](../src/composables/useProjectRelationships.ts) | `stakeholderLookup`, `engagements`                                                         |

`useOrgUnitForm` reads `orgIndex` and writes through `saveClient`. `useStakeholderForm`, `useProjectRelationshipForm` and `useTouchpointForm` write through the store's save methods.

---

## 5. How the CRM writes

Writes go through three layers: the store, `crm.service`, and the data provider.

1. **Store** ([`crm.store.ts`](../src/stores/crm.store.ts)): `saveClient`, `saveStakeholder`, `saveTouchpoint`, `deleteTouchpoint`, `saveAction`, `setActionDone`, `deleteAction`, `saveProjectRelationship`. Each builds a `CrmContext` (the current arrays, the signed-in staff ID, a clock and an ID generator), calls the service, then patches its own arrays. A failed write shows a toast and returns `{ ok: false }`.
2. **Service** ([`crm.service.ts`](../src/services/crm.service.ts)): pure orchestration. It calls the planners, then the provider.
3. **Provider** (`FirebaseDataProvider`): commits the plan.

**Planners and batches.** The planners are in [`utils/crmWrites.ts`](../src/utils/crmWrites.ts). Each returns a `CrmWriteSet`: `engagements`, `deleteEngagementIds`, `actions`, `deleteActionIds`, `stakeholders` and `levelHistory`.

| Service method                    | Planner                                                      | Commit                                                                    |
| --------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `saveTouchpoint`                  | `planTouchpointSave`                                         | `commitCrmWriteSet`                                                       |
| `deleteTouchpoint`                | `planTouchpointDelete`                                       | `commitCrmWriteSet`                                                       |
| `saveAction`                      | `planActionSave`                                             | `commitCrmWriteSet`                                                       |
| `deleteAction`                    | `planActionDelete`                                           | `commitCrmWriteSet`                                                       |
| `saveStakeholderRecord`           | `planStakeholderSave` (stamps `updatedAt` and `roleHistory`) | `saveStakeholder` (new) or `updateStakeholder` (edit), then level history |
| `saveClientRecord`                | none                                                         | `addClient` (new) or `updateClient` (edit), then level history            |
| (store) `saveProjectRelationship` | none                                                         | `updateProjectRelationship`                                               |

`commitCrmWriteSet` turns the set into one list of operations (touchpoint sets and deletes, action sets and deletes, level history sets) and commits it in chunks of at most 450 (`BATCH_WRITE_LIMIT`). A set that fits in one chunk is atomic. A larger one is not. Engagement and action sets are full-document `set`s, so they carry whatever derived values the loaded record already has (`scopeIds`, `unitIds`, `hasOpenActions`, `touchpointSubject`). The set adds `open` to every action (`!completedAt`) and `answeredFieldIds` and `multiValuedFieldIds` to every engagement (from `fieldAnswerIds`).

**Field allow-lists** are in [`crmWriteOps.ts`](../src/services/crmWriteOps.ts). Each builds an update that names its fields explicitly, so a CRM edit cannot overwrite fields it does not own. A field that is empty in the record is removed from the document (`DELETE_FIELD`).

| Constant                      | Used by                     | Fields                                                                                                                                                                                                                                                                                           |
| ----------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CLIENT_FIELDS`               | `clientUpdate`              | `name`, `sectorId`, `contactEmail`, `phone`, `website`, `headquarters`, `status`, `ownerIds`, `parentId`, `relationship`, `relationshipLevel`, `importanceLevel`, `regionId`, `tagIds`, `fields`, `links`, `archived`, `updatedAt`                                                               |
| `STAKEHOLDER_PROFILE_FIELDS`  | `stakeholderProfileUpdate`  | `fullName`, `clientId`, `isMainContact`, `jobTitle`, `email`, `phone`, `profileUrl`, `sectorIds`, `regionId`, `ownerId`, `supportingOwnerIds`, `cadence`, `relationshipLevel`, `importanceLevel`, `tagIds`, `fields`, `connections`, `playbook`, `links`, `roleHistory`, `archived`, `updatedAt` |
| `PROJECT_RELATIONSHIP_FIELDS` | `projectRelationshipUpdate` | `stakeholderIds`, `involvedAt`, `strategicValue`, `leadStaffId`, `tagIds`, `fields`                                                                                                                                                                                                              |

`stakeholderProfileUpdate` can take a narrower list of fields. `saveStakeholderRecord` adds `updatedAt`, and `roleHistory` when it changed.

**Level history.** `planLevelHistory` ([`utils/levels.ts`](../src/utils/levels.ts)) compares the previous and next record and returns one `LevelHistoryEntry` per changed level (`relationship` or `importance`). A new record gets entries for the levels it starts with. `crmService.recordLevelHistory` writes them with `commitCrmWriteSet`. This happens in a **second** write after the person or organisation save, so a failure between the two leaves the save without its history entry. The store then appends the returned entries to its `levelHistory` array. IDs use the `lvl` prefix, actions use `act`.

---

## 6. Cloud Functions

The `functions/` package is the `crm` Functions codebase (2nd gen, `nodejs24` runtime). It builds, and the emulators load it, but **it exports no Functions yet**. Its [recompute helpers](#recompute-helpers) exist, but nothing calls them.

| Name | Fires on | Does | File |
| ---- | -------- | ---- | ---- |

**Layout.**

| Path                                                          | Purpose                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`functions/package.json`](../functions/package.json)         | ESM package (`"type": "module"`, `main: lib/index.js`, engines Node 24). Scripts: `build`, `build:watch`, `test`, `typecheck` (`tsc --noEmit`). Depends on `firebase-admin` and `firebase-functions`.                                                                |
| [`functions/build.mjs`](../functions/build.mjs)               | esbuild bundles `src/index.ts` to `lib/index.js` (`platform: node`, `target: node24`, ESM). `firebase-admin` and `firebase-functions` stay external. `--watch` rebuilds on change.                                                                                   |
| [`functions/tsconfig.json`](../functions/tsconfig.json)       | Maps `@/*` to `../src/*`. esbuild resolves `@/` imports through it, so pure modules from `src/utils`, `src/types` and `src/config` are bundled into `lib/index.js`. Those modules must stay free of Firestore, Vue and browser imports.                              |
| [`functions/src/index.ts`](../functions/src/index.ts)         | The entry point. Every deployed Function is exported from here. It exports nothing today.                                                                                                                                                                            |
| [`functions/src/config.ts`](../functions/src/config.ts)       | `DATABASE_ID` and `REGION`, read from the env below.                                                                                                                                                                                                                 |
| [`functions/src/admin.ts`](../functions/src/admin.ts)         | `db`: the Admin SDK's Firestore on `DATABASE_ID`. The app is initialised once (`getApps()` guard).                                                                                                                                                                   |
| [`functions/src/reads.ts`](../functions/src/reads.ts)         | `loadScopeContext`, `loadMeetingTypeIds` and `stringField`. See [Recompute helpers](#recompute-helpers).                                                                                                                                                             |
| [`functions/src/writes.ts`](../functions/src/writes.ts)       | `writeIfChanged`. See [Recompute helpers](#recompute-helpers).                                                                                                                                                                                                       |
| [`functions/src/recompute.ts`](../functions/src/recompute.ts) | The `recompute*` helpers, `refreshActionSubjects` and `syncDigestRow`. See [Recompute helpers](#recompute-helpers).                                                                                                                                                  |
| [`functions/test/`](../functions/test/)                       | The Vitest suite, run against the Firestore emulator. `setup.ts` holds `clearFirestore()` and the environment guard. `smoke.test.ts` checks that `db` reaches the emulator and that `clearFirestore()` empties it. `recompute.test.ts` covers the recompute helpers. |
| `functions/lib/`                                              | Build output. Gitignored.                                                                                                                                                                                                                                            |

**Deploy config.** `firebase.json` declares one codebase: `source: functions`, `codebase: crm`, `runtime: nodejs24`, a `predeploy` build, and `ignore` for `node_modules`, `src`, `test` and logs. Company-specific values live only in env files:

| Variable                | Set in                                                                                             | Default       | Read by                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| `CRM_DATABASE_ID`       | `functions/.env.<projectId>` (gitignored; template in [`.env.example`](../functions/.env.example)) | `(default)`   | `DATABASE_ID` in `functions/src/config.ts`: the database `db` reads and writes.            |
| `FUNCTIONS_REGION`      | `functions/.env.<projectId>`                                                                       | `us-central1` | `REGION` in `functions/src/config.ts`: where the Functions deploy.                         |
| `VITE_FUNCTIONS_REGION` | The web app's `.env` (template in the root `.env.example`)                                         | `us-central1` | `functions` in [`lib/firebase.ts`](../src/lib/firebase.ts). Must match `FUNCTIONS_REGION`. |

**Local emulator.** `npm run dev` and `npm run emulators` ([`scripts/emulators.mjs`](../scripts/emulators.mjs)) install the functions dependencies if `functions/node_modules` is missing, build once, then run `build:watch` beside the emulators and stop it when they exit. The Functions emulator listens on `127.0.0.1:5001`. In emulator mode, [`lib/firebase.ts`](../src/lib/firebase.ts) connects its `functions` client to it.

**Tests.** `npm run test:functions` runs `firebase emulators:exec --config firebase.test.json --only firestore --project demo-agencyos-test "npm --prefix functions test"`.

- [`firebase.test.json`](../firebase.test.json) has the same `firestore` and `functions` config as `firebase.json`, on its own ports so it can run beside the dev emulators: Firestore `8180` (websocket `9160`), hub `4410`, logging `4510`, Functions `5011`. The emulator UI is off.
- Test files run one at a time (`fileParallelism: false`), because they share one database.
- `test/setup.ts` runs before every test file. It throws unless `GCLOUD_PROJECT` is `demo-agencyos-test` and `FIRESTORE_EMULATOR_HOST` is set, so the suite cannot touch the dev emulator's `demo-agencyos` data or a live project.
- `clearFirestore()` deletes every document in the test database (`DELETE /emulator/v1/projects/demo-agencyos-test/databases/(default)/documents`).
- [`functions/vitest.config.ts`](../functions/vitest.config.ts) sets `CRM_DATABASE_ID` to `''` in the test env, so `db` stays on `(default)`, the database `clearFirestore()` empties.
- The root `npm test` does not run these tests. Its Vitest config only includes `src/**/*.test.ts`.

### Recompute helpers

These are plain async functions on the Admin SDK. Each one reads source data, derives values with the pure helpers in `src/utils`, and writes only the fields whose values changed. Running one twice, or out of order, leaves the same result. **Nothing calls them yet.** No trigger, job or callable is exported, so today they write nothing.

**Reads** ([`reads.ts`](../functions/src/reads.ts)):

- `loadScopeContext(records)` returns a `ScopeContext` for `scopeFieldsFor`.
  - It reads every person in the records' `stakeholderIds` with one `getAll` on `stakeholders`.
  - It then reads units with `getAll` on `clients`, level by level: first the records' `clientId`s and those people's `clientId`s, then their `parentId`s, until no new id appears.
  - Only units that exist become keys in the parent map, so `ancestorIdsFrom` stops at a missing parent.
- `loadMeetingTypeIds()` reads `configurations/master/touchpointTypes` whole and returns `meetingTypeIds` of it.
- `stringField(snap, field)` returns a non-empty string field, or `undefined`.

**Writes** ([`writes.ts`](../functions/src/writes.ts)): `writeIfChanged(ref, current, next, { stamp })` returns whether it wrote.

- It diffs `next` against the stored `current` with `changedFields` ([`utils/crmDerived.ts`](../src/utils/crmDerived.ts)). Only the keys in `next` are compared. A key whose next value is `undefined` becomes `REMOVE`, written as `FieldValue.delete()`.
- With no change it writes nothing. Otherwise it makes one `ref.update`, adding `syncAt: serverTimestamp()` when `stamp` is true.
- If the document is gone, the update fails with `NOT_FOUND` and it returns `false`.
- `stamp: true` is used only for `stakeholders`, `clients` and `projects`. Engagement and action writes never stamp `syncAt`: the browser re-saves those documents in full with `set`, which would mangle a `Timestamp`.

Each helper below de-duplicates its ids, works on them in parallel, and skips an id whose document is missing.

| Helper                                 | Reads                                                                                                        | Queries                                                                                                                                                                                                                                                                                                                                              | Writes                                                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `recomputeTouchpoint(id)`              | `engagements/{id}`, then `loadScopeContext`. Returns `null` when the touchpoint is missing.                  | `actions` where `touchpointId == id` and `open == true`, `limit(1)`.                                                                                                                                                                                                                                                                                 | `scopeIds`, `unitIds`, `hasOpenActions`. No stamp. Returns `{ unitIds }`.                                                                                                |
| `recomputeAction(id)`                  | `actions/{id}`, `loadScopeContext` on its `clientId` and `stakeholderIds`, and `engagements/{touchpointId}`. | None.                                                                                                                                                                                                                                                                                                                                                | `open` (`!completedAt`), `scopeIds`, `unitIds`, and `touchpointSubject`, which is removed when there is no touchpoint or it has no subject. No stamp.                    |
| `refreshActionSubjects(touchpointId)`  | `engagements/{touchpointId}`.                                                                                | `actions` where `touchpointId == touchpointId`.                                                                                                                                                                                                                                                                                                      | `touchpointSubject` on each linked action. No stamp.                                                                                                                     |
| `recomputePeople(ids)`                 | `loadMeetingTypeIds()` once per call, then `stakeholders/{id}`.                                              | Per person: `engagements` where `stakeholderIds array-contains id`, by `date desc` then by `date asc`, each `limit(1)`. The same with `typeId == t`, `date asc`, `limit(1)`, once per meeting type, earliest wins (none without meeting types). `actions` where `stakeholderIds array-contains id` and `open == true`, by `dueDate asc`, `limit(1)`. | `lastTouchpointAt`, `firstTouchpointAt`, `firstMeetingAt`, `nextStepDueAt`, from `derivePersonActivity` on the query results. A value with no source is removed. Stamps. |
| `recomputeUnits(ids)`                  | `clients/{id}`.                                                                                              | `engagements` where `unitIds array-contains id`, by `date desc`, `limit(1)`.                                                                                                                                                                                                                                                                         | `lastTouchpointAt`. Stamps.                                                                                                                                              |
| `recomputeProjects(ids)`               | `projects/{id}`.                                                                                             | `engagements` where `stakeholderIds array-contains-any` (30 people per query, stopping at the first hit) and `date <= involvedAt`, `limit(1)`. Skipped when there is no `involvedAt` or no people. `collectionGroup('versions')` where `projectId == id`.                                                                                            | `influenced` (`isInfluenced` on the hits) and `approvedRevenue` (`calculateApprovedProjectBudget` on the versions; `0` when none is approved). Stamps.                   |
| `recomputeProjectsOfPeople(personIds)` | None.                                                                                                        | `projects` where `stakeholderIds array-contains` each person, ids only (`select()`).                                                                                                                                                                                                                                                                 | Runs `recomputeProjects` on the de-duplicated project ids.                                                                                                               |
| `syncDigestRow(kind, id, move)`        | The source document: `engagements`, `actions` or `levelHistory`.                                             | None.                                                                                                                                                                                                                                                                                                                                                | Its row in `crmDigests`, below.                                                                                                                                          |

**Digest rows.** `syncDigestRow` takes the source's day from `date`, `dueDate` or `changedAt` with `dayKeyOf`, then commits one batch:

- **Upsert.** If the source exists and has that date, it writes `set({ kind, day, syncAt: serverTimestamp(), rows: { [id]: row } })` to `crmDigests/{kind}_{day}`, with `mergeFields` `kind`, `day`, `syncAt` and `rows.<id>`. That replaces the one row whole and keeps the day's other rows. `merge: true` would deep-merge into the row and keep fields the record has since lost, such as `completedAt` on a reopened action.
- **Remove.** It deletes `rows.<id>` from `move.removeDay` when that isn't the current day, and from `move.upsertDay` when the source is gone: `set({ kind, day, syncAt: serverTimestamp(), rows: { [id]: FieldValue.delete() } }, { merge: true })`.
- A source with no date gets no row, but still leaves `move.removeDay`.
- A removal from a day that has no digest document creates a well-formed one, with `kind`, `day` and `syncAt` and no rows.

---

## 7. Indexes

[`firestore.indexes.json`](../firestore.indexes.json) is the `indexes` file in the `firestore` config of `firebase.json`. **No running CRM read uses these indexes yet.** Every browser CRM read is still a full-collection read, or the unfiltered collection-group read on `versions`. Other provider methods filter on a single field (for example `getEngagementsByClient`, and `getQuotesByProject` for one project), but the CRM does not call them. The collection-group field overrides below serve those existing non-CRM reads.

The composite indexes serve the queries of the server [recompute helpers](#recompute-helpers), which nothing calls yet. The helpers' other queries are equality filters or a single `array-contains`, which the automatic single-field indexes serve: `actions` on `touchpointId` (with `open` for `hasOpenActions`) and `projects` on `stakeholderIds`.

`firebase deploy --only firestore:indexes` may offer to delete indexes in the project that are not in this file. Answer no unless you know they are unused.

**Composite indexes.** All are collection-scoped.

| Collection    | Fields                                               | Supports                                                                                                                                     |
| ------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `engagements` | `stakeholderIds` CONTAINS, `date` DESC               | One person's touchpoints, newest first. `recomputePeople` (last touchpoint).                                                                 |
| `engagements` | `stakeholderIds` CONTAINS, `date` ASC                | One person's touchpoints, oldest first. `recomputePeople` (first touchpoint), and `recomputeProjects` (`array-contains-any` with `date <=`). |
| `engagements` | `stakeholderIds` CONTAINS, `typeId` ASC, `date` ASC  | One person's touchpoints of one type, oldest first. `recomputePeople` (first meeting).                                                       |
| `engagements` | `unitIds` CONTAINS, `date` DESC                      | One organisation unit's touchpoints, newest first. `recomputeUnits`.                                                                         |
| `actions`     | `stakeholderIds` CONTAINS, `open` ASC, `dueDate` ASC | One person's open (or done) actions, by due date. `recomputePeople` (next step).                                                             |

**Field overrides.** An override lists every index its field keeps, and replaces the automatic single-field indexes for that field. So each collection-group override also lists the automatic collection-scope indexes (ASC, DESC and array CONTAINS), and no index the defaults would have had is dropped.

| Field                | Indexes                                                | Serves                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `crmDigests.rows`    | none (`indexes: []`)                                   | Nothing. `rows` is deliberately not indexed. `crmDigests` is written by `syncDigestRow`, which nothing calls yet.                                                                                      |
| `leave.id`           | Collection ASC, DESC, CONTAINS; `COLLECTION_GROUP` ASC | `deleteLeaveRequest(id)`: a collection-group query on `leave` (under `staff/{staffId}`) with `where('id', '==', id)`.                                                                                  |
| `versions.id`        | Collection ASC, DESC, CONTAINS; `COLLECTION_GROUP` ASC | `getQuoteById(id)`: a collection-group query on `versions` with `where('id', '==', id)`.                                                                                                               |
| `versions.projectId` | Collection ASC, DESC, CONTAINS; `COLLECTION_GROUP` ASC | `getQuotesByProject(projectId)` for one project: a collection-group query on `versions` with `where('projectId', '==', projectId)`. Also `recomputeProjects` (`approvedRevenue`), with the same query. |

---

## 8. Caching

Memory only. The Firestore client in [`lib/firebase.ts`](../src/lib/firebase.ts) is created with `getFirestore`, with no persistence setup, so there is no IndexedDB cache. The only cache is the Pinia stores: `crm.store` (reloaded after 60 seconds or on `invalidate()`) and `configLists.store` (loaded once per session until `refresh()`). A page reload fetches everything again.

---

## 9. Keeping this current

This file describes the code as built, not the plan. Any change that adds or alters one of these things must update this file in the same commit:

- a collection or a stored field
- the owner of a computed field
- an index
- a query path (what the CRM reads, or how)
- a Cloud Function or scheduled job
- a cache

Check each name here against the code when you edit it. The plan and spec say what is coming. This file says what is true now.
