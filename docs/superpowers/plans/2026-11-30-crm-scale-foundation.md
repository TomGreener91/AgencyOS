# CRM scale foundation (phases 1–2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Cloud Functions that own the CRM's derived fields and digests (phase 1), then serve organisations, people and projects from a delta-synced persistent cache (phase 2).

**Architecture:** Pure logic in `src/utils/` is shared by the browser and a bundled `functions/` package. Trigger handlers are plain async functions, so they can be tested against the Firestore emulator without relying on trigger delivery. Thin `onDocumentWritten` wrappers call them. In the browser, a framework-free reference-sync orchestrator runs over a small adapter interface, and `crm.store` wires it to Firestore.

**Tech Stack:** Vue 3, Pinia, TypeScript (strict), Vitest 5, Firebase JS SDK 12, `firebase-functions` (2nd gen) and `firebase-admin` on Node 24, esbuild, and the firebase-tools 15 emulators.

**Spec:** `docs/superpowers/specs/2026-11-30-crm-data-at-scale-design.md`

Phases 3–6 (direct queries, list callables, Insights on digests, clean-up) get their own plans once this one has shipped.

## Global Constraints

- Commit as the repo's configured git user. No `Co-authored-by` lines, AI attribution or session links. Use conventional prefixes (`feat:`, `fix:`, `docs:`, `test:`, `build:`), a lowercase subject, and body lines under 100 characters.
- Never stage or edit the user's uncommitted work-in-progress: `src/components/crm/actions/ActionListItem.vue` and `src/views/ProjectDetailView.vue`. Always `git add` explicit paths.
- **Keep `docs/crm-data-reference.md` current.** A task that adds or changes a collection, stored field, field owner, index, query path, Function, job or cache updates that file in the same commit. The file describes the code as built, not the plan.
- Emulators only. Never sign in to the live project and never print `.env` values. Emulator debug accounts are fine.
- Executing this plan includes running the tests and type checks each task names: `npm test`, `npm run test:functions` and `npm run lint:types`.
- AGENTS.md rules:
  - `logger`, never `console`, in `src/`. Functions use `logger` from `firebase-functions`.
  - A 1-line JSDoc on every export.
  - SFC block order: template, then script, then style.
  - `ref()` over `reactive()`.
  - Shared UI primitives only.
  - RTL logical properties.
- Company-specific values live only in deploy env:
  - `CRM_DATABASE_ID` and `FUNCTIONS_REGION` in `functions/.env.<projectId>` (gitignored)
  - `VITE_FUNCTIONS_REGION` for the browser
  - Defaults: `(default)` and `us-central1`
- Functions runtime: `nodejs24`.
- The client never writes trigger-owned fields:
  - stakeholder `lastTouchpointAt`, `nextStepDueAt`, `firstTouchpointAt`, `firstMeetingAt`
  - client `lastTouchpointAt`
  - project `influenced`, `approvedRevenue`
- The client stamps `syncAt: serverTimestamp()` on every write to `clients`, `stakeholders` and `projects`.

## Review Focus

1. **Missing composite indexes.** The emulator doesn't enforce indexes, so a missing one fails only on the live project, as `FAILED_PRECONDITION` in the Functions logs. Expected: every server query in Tasks 9–11 has a matching entry in `firestore.indexes.json`. Task 8 lists them; Task 13's README tells the deployer to check the logs after the first backfill.
2. **A Firestore `Timestamp` round-tripping into a write.** `sanitizeValue` turns a `Timestamp` into a plain `{seconds, nanoseconds}` map. Expected: reading converts `syncAt` to milliseconds, and project writes strip `syncAt` and the derived fields (Task 6 tests both).
3. **An optimistic save reverted by a sync snapshot.** Expected: a record saved locally stays visible until the server version arrives. Snapshots only merge the documents they carry (Task 14, test `merge keeps records the sink already holds`).
4. **A job spanning several chunks, or delivered twice.** Expected: a restamp of more documents than one chunk completes, and a duplicate event for an old step does nothing (Task 11 tests run with chunk size 2).
5. **Two open tabs.** Expected: both tabs receive live changes, and closing the first tab doesn't stop updates in the second (Task 19's manual check).

---

## Phase 1 — Foundation

### Task 0: CRM data reference document

**Files:**

- Create: `docs/crm-data-reference.md`
- Modify: `AGENTS.md` (one bullet under _Directory & Module Structure_ pointing to the new file), `README.md` (a link in the CRM section)

**Interfaces:**

- Produces: `docs/crm-data-reference.md`, which every later task updates. It is a reference for the user and for future agents, describing the code at this commit, not the planned design; the spec covers the plans. Its sections, in order:
  1. **Overview:** the CRM's data at a glance, and a link to the spec for where it is heading.
  2. **Collections:** one table row per collection, with:
     - the Firestore path
     - the TypeScript type and its file
     - its purpose and key fields
     - who writes it (service method)
     - whether the CRM loads it whole

     It covers `clients`, `stakeholders`, `projects`, `engagements`, `actions`, `levelHistory`, `projects/{projectId}/quotes/{quoteGroupId}/versions/{versionId}` and `configurations/master/{listKey}/{itemId}` (config lists and custom fields). Every other root collection the app uses (the `rootCollections` list in `clearDatabase` in `firebase.service.ts`) gets one line with its path and purpose.

  3. **Field ownership:** each computed or denormalised field, who computes it, and where. Today that is `stakeholder.lastTouchpointAt` and `nextStepDueAt`, computed by `refreshActivity` in `utils/crmWrites.ts` and written by `commitCrmWriteSet`.
  4. **How the CRM reads:** what `crm.store` loads and when (`refresh`, `ensureLoaded`, the 60-second staleness and `invalidate`), and which composables read which arrays.
  5. **How the CRM writes:**
     - `crm.service` planners feeding `commitCrmWriteSet` batches
     - the `crmWriteOps` field allow-lists (`CLIENT_FIELDS`, `STAKEHOLDER_PROFILE_FIELDS`, `PROJECT_RELATIONSHIP_FIELDS`)
     - level-history records
  6. **Cloud Functions:** "None yet", above an empty table with the columns Name, Fires on, Does and File.
  7. **Indexes:** "No `firestore.indexes.json` yet."
  8. **Caching:** memory only, with Firestore persistence off.
  9. **Keeping this current:** the Global Constraints rule above, in plain words.

- [ ] **Step 1: Read the sources:** `src/types/index.ts`, `src/types/crm.ts`, `src/types/config.ts`, `src/services/firebase.service.ts`, `src/services/crm.service.ts`, `src/services/crmWriteOps.ts`, `src/utils/crmWrites.ts` and `src/stores/crm.store.ts`.
- [ ] **Step 2: Write the document and the two pointers.**
- [ ] **Step 3: Verify.** Grep each service method and constant the document names in `src/services/` and `src/utils/`. Expected: every name is found.
- [ ] **Step 4: Commit** `docs: add the crm data reference` with the three files.

### Task 1: Derived-field types, ownership lists and the loop guard

**Files:**

- Modify: `src/types/index.ts` (`Client`, `Engagement`, `Project`)
- Modify: `src/types/crm.ts` (`ActionItem`, `Stakeholder`)
- Create: `src/utils/crmDerived.ts`
- Test: `src/utils/crmDerived.test.ts`

**Interfaces:**

- Produces, as new optional type fields:
  - `Engagement`: `scopeIds?: string[]`, `unitIds?: string[]`, `hasOpenActions?: boolean`, `answeredFieldIds?: string[]`, `multiValuedFieldIds?: string[]`
  - `ActionItem`: `open?: boolean`, `scopeIds?: string[]`, `unitIds?: string[]`, `touchpointSubject?: string`
  - `Stakeholder`: `firstTouchpointAt?: string`, `firstMeetingAt?: string`, `syncAt?: number`
  - `Client`: `lastTouchpointAt?: string`, `syncAt?: number`
  - `Project`: `influenced?: boolean`, `approvedRevenue?: number`, `syncAt?: number`
  - `syncAt` is milliseconds in the app; it is stored as a `Timestamp`.
- Produces, from `crmDerived.ts`:
  - `type CrmCollection = 'engagements' | 'actions' | 'stakeholders' | 'clients' | 'projects'`
  - `REFERENCE_COLLECTIONS = ['clients', 'stakeholders', 'projects'] as const`
  - `type ReferenceCollection = (typeof REFERENCE_COLLECTIONS)[number]`
  - `TRIGGER_OWNED_FIELDS: Record<CrmCollection, readonly string[]>`:
    - engagements: `scopeIds`, `unitIds`, `hasOpenActions`
    - actions: `scopeIds`, `unitIds`, `touchpointSubject`
    - stakeholders: `lastTouchpointAt`, `nextStepDueAt`, `firstTouchpointAt`, `firstMeetingAt`
    - clients: `lastTouchpointAt`
    - projects: `influenced`, `approvedRevenue`
  - `SYNC_FIELD = 'syncAt'`
  - `sameValue(a: unknown, b: unknown): boolean`
  - `isDerivedOnlyChange(collection: CrmCollection, before?: Record<string, unknown>, after?: Record<string, unknown>): boolean`

- [ ] **Step 1: Write the failing tests**

```ts
describe('sameValue', () => {
  it('compares arrays and objects deeply, ignoring key order', () => {
    expect(sameValue({ a: [1, { b: 2 }], c: 1 }, { c: 1, a: [1, { b: 2 }] })).toBe(true);
    expect(sameValue(['a', 'b'], ['b', 'a'])).toBe(false);
  });
  it('uses isEqual when a value has one', () => {
    const ts = (n: number) => ({ n, isEqual: (o: { n: number }) => o.n === n });
    expect(sameValue(ts(1), ts(1))).toBe(true);
    expect(sameValue(ts(1), ts(2))).toBe(false);
  });
});

describe('isDerivedOnlyChange', () => {
  const person = { id: 'p1', fullName: 'Ann', clientId: 'uk' };
  it('is true when only trigger-owned or stamp fields changed', () =>
    expect(
      isDerivedOnlyChange('stakeholders', person, {
        ...person,
        lastTouchpointAt: '2026-11-01',
        syncAt: 5,
      }),
    ).toBe(true));
  it('is false when a user field changed', () =>
    expect(isDerivedOnlyChange('stakeholders', person, { ...person, fullName: 'Bea' })).toBe(
      false,
    ));
  it('is false for creates and deletes', () => {
    expect(isDerivedOnlyChange('stakeholders', undefined, person)).toBe(false);
    expect(isDerivedOnlyChange('stakeholders', person, undefined)).toBe(false);
  });
  it('is true for a write that changed nothing', () =>
    expect(isDerivedOnlyChange('engagements', person, { ...person })).toBe(true));
});
```

- [ ] **Step 2: Run** `npx vitest run src/utils/crmDerived.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement the type fields and `crmDerived.ts`.** In `sameValue`, values with an `isEqual` function compare through it; arrays compare in order; plain objects compare by key set and value. `isDerivedOnlyChange` compares the union of keys, excluding `TRIGGER_OWNED_FIELDS[collection]` and `syncAt`.
- [ ] **Step 4: Run** `npx vitest run src/utils/crmDerived.test.ts`, then `npm run lint:types`. Expected: PASS; type check clean apart from the existing `ProjectDetailView.vue` `showAllSections` errors.
- [ ] **Step 5: Commit** `feat: add crm derived-field types and loop guard` with the four files.

### Task 2: Scope fields

**Files:** Modify `src/utils/crmDerived.ts`; test `src/utils/crmDerived.test.ts`.

**Interfaces:**

- Consumes: `ancestorsOf` and `OrgIndex` from `@/utils/orgTree`.
- Produces:
  - `type ScopeContext = { personUnit: (stakeholderId: string) => string | undefined; ancestorIds: (unitId: string) => string[] }`
  - `scopeFieldsFor(record: { clientId?: string; stakeholderIds?: string[] }, ctx: ScopeContext): { unitIds: string[]; scopeIds: string[] }`. Both arrays are sorted and unique.
  - `ancestorIdsFrom(parents: ReadonlyMap<string, string | undefined>, unitId: string): string[]`. Root first, excluding the unit itself, and it stops on a cycle.
  - `scopeContextFromIndex(index: OrgIndex, people: ReadonlyMap<string, Pick<Stakeholder, 'clientId'>>): ScopeContext`

- [ ] **Step 1: Write the failing tests.** Fixture: `group` is a root; `uk` sits under `group`; `water` and `rail` sit under `uk`; person `p1` is in `rail`.
  - `scopeFieldsFor({ clientId: 'water', stakeholderIds: ['p1'] }, ctx)` returns `{ unitIds: ['rail', 'water'], scopeIds: ['group', 'rail', 'uk', 'water'] }`.
  - A person whose unit is unknown adds nothing.
  - `scopeFieldsFor({ stakeholderIds: [] }, ctx)` returns `{ unitIds: [], scopeIds: [] }`.
  - `ancestorIdsFrom(new Map([['a', 'b'], ['b', 'a']]), 'a')` returns `['b']`.
  - `scopeContextFromIndex` gives the same result as the hand-built `ctx`.
- [ ] **Step 2: Run** `npx vitest run src/utils/crmDerived.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the three functions.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: derive touchpoint and action scope`.

### Task 3: Person activity and meeting types

**Files:** Modify `src/utils/crmDerived.ts` and `src/utils/crmWrites.ts`; test `src/utils/crmDerived.test.ts`.

**Interfaces:**

- Consumes: `readAttr` from `@/utils/configItems` and `CONFIG_LISTS` from `@/config/configLists`.
- Produces:
  - `type PersonActivity = { lastTouchpointAt?: string; nextStepDueAt?: string; firstTouchpointAt?: string; firstMeetingAt?: string }`
  - `derivePersonActivity(stakeholderId: string, touchpoints: ReadonlyArray<Pick<Engagement, 'date' | 'typeId' | 'stakeholderIds'>>, actions: ReadonlyArray<Pick<ActionItem, 'dueDate' | 'completedAt' | 'stakeholderIds'>>, isMeetingType: (typeId?: string) => boolean): PersonActivity`. Keys with no value are omitted.
  - `meetingTypeIds(types: readonly ConfigItem[]): Set<string>`, which reads the `countsAsMeeting` attribute.
  - `deriveStakeholderActivity` in `crmWrites.ts` keeps its signature and returns only the `lastTouchpointAt` and `nextStepDueAt` from `derivePersonActivity`.

- [ ] **Step 1: Write the failing tests.** Fixture:
  - touchpoints `2026-01-05` (type `call`), `2026-02-10` (`meeting`) and `2026-03-01` (`call`), all with `p1`
  - an open action due `2026-04-01` and a completed action due `2026-03-15`

  Expected `derivePersonActivity('p1', …, (t) => t === 'meeting')`: `{ lastTouchpointAt: '2026-03-01', firstTouchpointAt: '2026-01-05', firstMeetingAt: '2026-02-10', nextStepDueAt: '2026-04-01' }`. For a person with nothing it returns `{}`. `meetingTypeIds` returns only the ids whose attrs have `countsAsMeeting: true`.

- [ ] **Step 2: Run** `npx vitest run src/utils/crmDerived.test.ts src/utils/crmWrites.test.ts`. Expected: the new tests FAIL; the existing `crmWrites` tests pass.
- [ ] **Step 3: Implement both functions, and make `deriveStakeholderActivity` delegate.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: derive first touchpoint and first meeting`.

### Task 4: What each write affects, digest rows, and field answers

**Files:** Modify `src/utils/crmDerived.ts`; test `src/utils/crmDerived.test.ts`.

**Interfaces:**

- Produces:
  - `dayKeyOf(value: string): string`, the first 10 characters.
  - `type DigestMove = { upsertDay?: string; removeDay?: string }`
  - `digestMove(beforeDay?: string, afterDay?: string): DigestMove`. `removeDay` is set when `beforeDay` exists and differs from `afterDay`.
  - `touchpointEffects(before?: Engagement, after?: Engagement, afterUnitIds?: readonly string[]): { personIds: string[]; unitIds: string[]; subjectChanged: boolean; digest: DigestMove }`.
    - `unitIds` is the union of `before.unitIds` (or `[before.clientId]` when unstamped) and `afterUnitIds`.
    - The digest uses the days of `date`.
  - `actionEffects(before?: ActionItem, after?: ActionItem): { personIds: string[]; touchpointIds: string[]; digest: DigestMove }`. The digest uses the days of `dueDate`.
  - `type DigestKind = 'touchpoints' | 'actions' | 'levelHistory'`, and `digestDocId(kind: DigestKind, day: string): string`, which returns `${kind}_${day}`.
  - `touchpointDigestRow(e: Engagement)`, picking `id`, `date`, `clientId`, `typeId`, `stakeholderIds` and `internalAttendeeIds`.
  - `actionDigestRow(a: ActionItem)`, picking `id`, `dueDate`, `completedAt`, `ownerId`, `clientId` and `stakeholderIds`.
  - `levelHistoryDigestRow(h: LevelHistoryEntry)`, the whole entry.
  - None of the row builders emits an `undefined` value.
  - `fieldAnswerIds(fields?: CustomFieldValues): { answeredFieldIds: string[]; multiValuedFieldIds: string[] }`, sorted. A field with an empty array counts as unanswered.
  - Change detectors:
    - `movedUnit(before?: Pick<Stakeholder, 'clientId'>, after?: Pick<Stakeholder, 'clientId'>): boolean`, true only for an update whose `clientId` differs.
    - `movedParent(before?: Client, after?: Client): boolean`, the same rule for `parentId`.
    - `influenceInputsChanged(before?: Project, after?: Project): boolean`, true for a create, or when `involvedAt` changes or `stakeholderIds` changes as a set.
    - `meetingFlagChanged(before?: ConfigItem, after?: ConfigItem): boolean`
    - `needsSyncStamp(collection: ReferenceCollection, before?: Record<string, unknown>, after?: Record<string, unknown>): boolean`, true when `after` exists, the change is not derived-only, and `syncAt` is unchanged (both undefined counts as unchanged).

- [ ] **Step 1: Write the failing tests.** One `it` per function, with concrete fixtures:
  - A date edit from `2026-11-01` to `2026-11-03` gives `{ upsertDay: '2026-11-03', removeDay: '2026-11-01' }`. A delete gives `{ removeDay }` only.
  - `touchpointEffects` unions people across before and after.
  - The digest row for a touchpoint without `typeId` has no `typeId` key and no `subject` or `notes`.
  - `fieldAnswerIds({ a: ['x'], b: ['x', 'y'], c: [] })` returns `{ answeredFieldIds: ['a', 'b'], multiValuedFieldIds: ['b'] }`.
  - `needsSyncStamp` is true for a create without `syncAt`, false when `syncAt` changed, and false for a derived-only change.
- [ ] **Step 2: Run** `npx vitest run src/utils/crmDerived.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: plan trigger effects and digest rows`.

### Task 5: Job steps

**Files:** Create `src/utils/crmJobs.ts`; test `src/utils/crmJobs.test.ts`.

**Interfaces:**

- Produces:
  - `type CrmJobKind = 'backfill' | 'restampUnit' | 'restampPerson' | 'meetingType'`
  - `type JobStage = { collection: 'crmDigests' | 'engagements' | 'actions' | 'levelHistory' | 'stakeholders' | 'clients' | 'projects'; task: 'clearDigests' | 'touchpoint' | 'action' | 'openActions' | 'levelHistory' | 'person' | 'unit' | 'project' }`
  - `type CrmJob = { id: string; kind: CrmJobKind; subjectId?: string; state: 'queued' | 'running' | 'done' | 'failed'; stage: number; cursor?: string; step: number; processed: number; error?: string; createdBy: string; createdAt: string; updatedAt: string }`
  - `JOB_CHUNK_SIZE = 400`
  - `jobStages(kind: CrmJobKind): readonly JobStage[]`
  - `advanceJob(job: CrmJob, chunk: { count: number; lastId?: string }, chunkSize: number, now: string): CrmJob`
  - `shouldRunJob(before?: CrmJob, after?: CrmJob): boolean`

- [ ] **Step 1: Write the failing tests.**

```ts
it('orders the backfill stages so open flags exist before hasOpenActions', () =>
  expect(jobStages('backfill').map((s) => `${s.collection}:${s.task}`)).toEqual([
    'crmDigests:clearDigests',
    'engagements:touchpoint',
    'actions:action',
    'engagements:openActions',
    'levelHistory:levelHistory',
    'stakeholders:person',
    'clients:unit',
    'projects:project',
  ]));
it('restamps a moved unit through its touchpoints then actions', () =>
  expect(jobStages('restampUnit').map((s) => s.task)).toEqual(['touchpoint', 'action']));
it('keeps the cursor while chunks come back full', () =>
  expect(advanceJob(job({ stage: 1 }), { count: 2, lastId: 'e9' }, 2, NOW)).toMatchObject({
    stage: 1,
    cursor: 'e9',
    step: 1,
    processed: 2,
    state: 'running',
  }));
// job(overrides) builds a running backfill job at stage 0, step 0, processed 0.
it('moves to the next stage on a short chunk, and finishes after the last', () => {
  expect(advanceJob(job({ stage: 1, cursor: 'e9' }), { count: 1 }, 2, NOW)).toMatchObject({
    stage: 2,
    cursor: undefined,
  });
  expect(advanceJob(job({ stage: 7 }), { count: 0 }, 2, NOW).state).toBe('done');
});
it('runs only on a new step or a new queued job', () => {
  expect(shouldRunJob(undefined, job({ state: 'queued' }))).toBe(true);
  expect(shouldRunJob(job({ step: 1 }), job({ step: 1 }))).toBe(false);
  expect(shouldRunJob(job({ step: 1 }), job({ step: 2 }))).toBe(true);
  expect(shouldRunJob(job({ step: 2 }), job({ step: 3, state: 'done' }))).toBe(false);
});
```

`restampPerson` stages: `['touchpoint', 'action']`. `meetingType` stage: `['person']` over `engagements`.

- [ ] **Step 2: Run** `npx vitest run src/utils/crmJobs.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add chunked crm job steps`.

### Task 6: Client writes: open flags, field answers, sync stamps, no derived fields

**Files:**

- Modify: `src/utils/crmWrites.ts`, `src/services/crmWriteOps.ts`, `src/services/firebase.service.ts`
- Create: `src/utils/referenceSync.ts` (only `syncAtMillis` in this task)
- Test: `src/utils/crmWrites.test.ts`, `src/services/crmWriteOps.test.ts`, `src/utils/referenceSync.test.ts`

**Interfaces:**

- Consumes: `fieldAnswerIds` and `TRIGGER_OWNED_FIELDS` from Tasks 1 and 4.
- Produces:
  - Every `ActionItem` in a `CrmWriteSet` has `open === !completedAt`.
  - Every engagement in a `CrmWriteSet` carries `answeredFieldIds` and `multiValuedFieldIds` from its `fields`.
  - `CrmWriteSet.stakeholders` is now applied in memory only, documented on the type. `commitCrmWriteSet` no longer writes it, and `stakeholderActivityUpdate` and its fields list are deleted.
  - `withoutServerFields<T extends object>(collection: CrmCollection, record: T): T`, in `crmWriteOps.ts`, drops `TRIGGER_OWNED_FIELDS[collection]` and `syncAt`.
  - `syncAtMillis(value: unknown): number | undefined`: a number stays as it is, an object with `toMillis()` is converted, and anything else is `undefined`.
  - In `firebase.service.ts`, writes to `clients`, `stakeholders` and `projects` add `syncAt: serverTimestamp()`:
    - `addClient`, `updateClient`, `saveStakeholder`, `updateStakeholder`
    - `updateProjectRelationship`, `addProject`, `updateProject`, `updateProjectStatus`
    - the project update inside `approveQuoteAndActivateProject`
  - `addProject` and `updateProject` pass the project through `withoutServerFields('projects', …)` first.
  - The reference readers (`getClients`, `getClientById`, `getStakeholders`, `getProjects`, `getProjectsByClient` and `getProjectById`) map `syncAt` through `syncAtMillis`.

- [ ] **Step 1: Write the failing tests.**
  - `crmWrites.test.ts`: `planTouchpointSave` with drafts, one completed, gives actions whose `open` values are `[true, false]`. A touchpoint with `fields: { f1: ['a', 'b'] }` is saved with `answeredFieldIds: ['f1']` and `multiValuedFieldIds: ['f1']`. `planActionSave` on a completed action gives `open: false`.
  - `crmWriteOps.test.ts`: `withoutServerFields('projects', { id: 'p', name: 'X', influenced: true, approvedRevenue: 5, syncAt: 1 })` returns `{ id: 'p', name: 'X' }`.
  - `referenceSync.test.ts`: `syncAtMillis({ toMillis: () => 42 })` is `42`; `syncAtMillis(7)` is `7`; `syncAtMillis('x')` is `undefined`.
- [ ] **Step 2: Run** `npx vitest run src/utils/crmWrites.test.ts src/services/crmWriteOps.test.ts src/utils/referenceSync.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Remove the `stakeholderActivityUpdate` test cases together with the function.
- [ ] **Step 4: Run** `npm test`, then `npm run lint:types`. Expected: all tests pass; type check as in Task 1.
- [ ] **Step 5: Commit** `feat: stamp reference writes and stop writing derived fields`.

### Task 7: Shared admin check

**Files:** Create `src/utils/permissions.ts`; modify `src/stores/auth.store.ts`; test `src/utils/permissions.test.ts`.

**Interfaces:**

- Produces:
  - `legacyPermissionId(staff: Staff): string | undefined`, moved from `auth.store`.
  - `isAdminStaff(staff: Staff | null | undefined): boolean`, true for `permissionIds` containing `perm_admin` or a legacy `permissionId` of `perm_admin`.
  - `auth.store` `isAdmin` and `userRole` use them, with no behaviour change.

- [ ] **Step 1: Write the failing tests.** Cover three cases: `permissionIds: ['perm_admin']`, legacy `permissionId: 'perm_admin'`, and `permissionIds: ['perm_staff']`; plus `null`.
- [ ] **Step 2: Run** `npx vitest run src/utils/permissions.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement, and switch `auth.store` over.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor: share the admin check with the server`.

### Task 8: Functions package, emulator wiring and the test harness

**Files:**

- Create in `functions/`: `package.json`, `tsconfig.json`, `build.mjs`, `vitest.config.ts`, `.env.example`, `src/index.ts`, `src/config.ts`, `src/admin.ts`, `test/setup.ts`, `test/smoke.test.ts`
- Create: `firestore.indexes.json`
- Modify: `firebase.json`, `scripts/emulators.mjs`, `package.json` (scripts only), `.gitignore`, `.prettierignore`, `eslint.config.js` (ignores), `src/lib/firebase.ts`

**Interfaces:**

- Produces:
  - `functions/src/config.ts`: `DATABASE_ID = process.env.CRM_DATABASE_ID || '(default)'` and `REGION = process.env.FUNCTIONS_REGION || 'us-central1'`.
  - `functions/src/admin.ts`: `db: Firestore`, the Admin SDK on `DATABASE_ID`.
  - `functions/test/setup.ts`:
    - `clearFirestore(): Promise<void>`, which sends `DELETE http://$FIRESTORE_EMULATOR_HOST/emulator/v1/projects/demo-agencyos-test/databases/(default)/documents`.
    - It throws unless `GCLOUD_PROJECT === 'demo-agencyos-test'`, so a test run can never wipe the dev emulator's `demo-agencyos` data.
  - Root script: `"test:functions": "firebase emulators:exec --only firestore --project demo-agencyos-test \"npm --prefix functions test\""`
  - `src/lib/firebase.ts`: `functions`, from `getFunctions(app, import.meta.env.VITE_FUNCTIONS_REGION || 'us-central1')`, connected to the emulator when `usingEmulators`.
- Package setup:
  - `functions/package.json`: `"type": "module"`, `"main": "lib/index.js"`, `"engines": { "node": "24" }`.
  - Scripts: `build` (`node build.mjs`), `build:watch` (`node build.mjs --watch`), `test` (`vitest run`).
  - Dependencies: the current `firebase-admin` and `firebase-functions` majors at install time.
  - Dev dependencies: `esbuild`, `typescript`, and `vitest` on the root's major (5).
- `build.mjs`:
  - esbuild bundle from `src/index.ts` to `lib/index.js`
  - `platform: 'node'`, `target: 'node24'`, `format: 'esm'`
  - `external: ['firebase-admin', 'firebase-functions']`
  - It resolves `@/` through `functions/tsconfig.json` `paths` (`"@/*": ["../src/*"]`).
- `firebase.json`:
  - `"functions": [{ "source": "functions", "codebase": "crm", "runtime": "nodejs24", "predeploy": ["npm --prefix \"$RESOURCE_DIR\" run build"], "ignore": ["node_modules", "src", "test", "*.log"] }]`
  - `"firestore": { "rules": …, "indexes": "firestore.indexes.json" }`
  - `"emulators.functions": { "host": "127.0.0.1", "port": 5001 }`
- `firestore.indexes.json` composite indexes:
  - `engagements`: `stakeholderIds` CONTAINS + `date` DESC
  - `engagements`: `stakeholderIds` CONTAINS + `date` ASC
  - `engagements`: `stakeholderIds` CONTAINS + `typeId` ASC + `date` ASC
  - `engagements`: `unitIds` CONTAINS + `date` DESC
  - `actions`: `stakeholderIds` CONTAINS + `open` ASC + `dueDate` ASC
- `firestore.indexes.json` field overrides:
  - `crmDigests.rows` with `indexes: []`
  - `versions.projectId` with a `COLLECTION_GROUP` ASC index
- `scripts/emulators.mjs` before spawning the emulators:
  1. If `functions/node_modules` is missing, run `npm --prefix functions install`.
  2. Run `npm --prefix functions run build` synchronously.
  3. Spawn `npm --prefix functions run build:watch` and kill it when the emulators exit.
- `.gitignore`: add `functions/lib/`. The existing `.env.*` rule already covers the functions env files.

- [ ] **Step 1: Write the smoke test** `functions/test/smoke.test.ts`. It imports `db`, writes `probe/one` with `{ ok: true }`, reads it back, and expects `ok` to be `true`. Then it calls `clearFirestore()` and expects the document to be gone.
- [ ] **Step 2: Run** `npm run test:functions`, with `npm run dev` stopped. Expected: FAIL until the package exists, then (after Step 3) PASS.
- [ ] **Step 3: Create the package and wiring listed above.** `src/index.ts` exports nothing yet.
- [ ] **Step 4: Run** `npm --prefix functions run build`, then `npm run test:functions`. Expected: `lib/index.js` exists and the smoke test passes. Start `npm run dev` and check that the emulator UI at `http://127.0.0.1:4000` lists Functions; stop it.
- [ ] **Step 5: Commit** `build: add the crm functions package and emulator`.

### Task 9: Server reads and recompute helpers

**Files:**

- Create: `functions/src/reads.ts`, `functions/src/writes.ts`, `functions/src/recompute.ts`
- Test: `functions/test/recompute.test.ts`
- Modify: `src/utils/crmDerived.ts`, adding `changedFields`

**Interfaces:**

- Consumes: Tasks 1–4, and `calculateApprovedProjectBudget` and `isInfluenced`.
- Produces:
  - `REMOVE: unique symbol`, and `changedFields(current: Record<string, unknown>, next: Record<string, unknown>): Record<string, unknown>`, in `crmDerived.ts`. The result holds only the keys whose values differ, with `REMOVE` for keys that became `undefined`. A Vitest test goes in `src/utils/crmDerived.test.ts`.
  - `writeIfChanged(ref: DocumentReference, current: Record<string, unknown>, next: Record<string, unknown>, opts: { stamp: boolean }): Promise<boolean>`, in `writes.ts`. It maps `REMOVE` to `FieldValue.delete()`, adds `syncAt: FieldValue.serverTimestamp()` when `stamp` is true, and does nothing when nothing changed.
  - `loadScopeContext(records: ReadonlyArray<{ clientId?: string; stakeholderIds?: string[] }>): Promise<ScopeContext>`, in `reads.ts`. It reads the people with `getAll`, then walks unit parents level by level with `getAll`.
  - `loadMeetingTypeIds(): Promise<Set<string>>`, which reads `configurations/master/touchpointTypes`.
  - In `recompute.ts`:
    - `recomputeTouchpoint(id: string): Promise<{ unitIds: string[] } | null>` writes `scopeIds`, `unitIds` and `hasOpenActions` (an `actions` query on `touchpointId == id` and `open == true`, `limit(1)`).
    - `recomputeAction(id: string): Promise<void>` writes `open`, `scopeIds`, `unitIds` and `touchpointSubject`.
    - `recomputePeople(ids: readonly string[]): Promise<void>` runs these queries per person:
      - last: `stakeholderIds array-contains` with `date desc`, `limit 1`
      - first: the same with `date asc`
      - first meeting: one query per meeting type id, taking the earliest
      - next step: actions with `open == true` and `dueDate asc`, `limit 1`
      - It writes with `stamp: true`.
    - `recomputeUnits(ids: readonly string[]): Promise<void>` reads `unitIds array-contains` with `date desc`, `limit 1`, and stamps.
    - `recomputeProjects(ids: readonly string[]): Promise<void>`:
      - `influenced`: `stakeholderIds array-contains-any` (in chunks of 30) with `date <= involvedAt`, `limit 1`
      - `approvedRevenue`: `collectionGroup('versions')` with `projectId ==`
      - It stamps.
    - `recomputeProjectsOfPeople(personIds: readonly string[]): Promise<void>`
    - `refreshActionSubjects(touchpointId: string): Promise<void>`
    - `syncDigestRow(kind: DigestKind, id: string, move: DigestMove): Promise<void>`. It reads the source document. If it exists, it does `set({ kind, day, syncAt, rows: { [id]: row } }, { merge: true })` on its current day. It removes `rows.<id>` from `move.removeDay` when that differs from the current day, and from `move.upsertDay` when the source is gone.

- [ ] **Step 1: Write the failing tests.** Each test seeds through `db` and starts with `clearFirestore()`.
  - **`changedFields`** (Vitest in `src`): `changedFields({ a: 1, b: 2 }, { a: 1, b: undefined, c: 3 })` deep-equals `{ b: REMOVE, c: 3 }`.
  - **`recomputeTouchpoint stamps scope from the unit and its people's units`**: Task 2's tree, with touchpoint `e1` at `water` involving `p1`. Expected `scopeIds` `['group', 'rail', 'uk', 'water']`, `unitIds` `['rail', 'water']`, `hasOpenActions` `false`.
  - **`recomputeTouchpoint sets hasOpenActions for an open linked action`.**
  - **`recomputePeople derives last, first, first meeting and next step`**: Task 3's fixture, plus touchpoint type docs `call` and `meeting` (with `countsAsMeeting`). Expected: Task 3's values, and `syncAt` is set.
  - **`recomputePeople removes fields when nothing remains`.**
  - **`recomputePeople writes nothing when values are unchanged`**: call it twice; the second call leaves `syncAt` `isEqual` to the first.
  - **`recomputeUnits uses touchpoints whose unitIds include the unit`.**
  - **`recomputeProjects sets influenced and approvedRevenue`**: two approved versions of one quote group. Expected `approvedRevenue` equals `calculateApprovedProjectBudget(versions)`.
  - **`syncDigestRow moves a row when the date changes`**, and **`syncDigestRow removes the row when the source is deleted`**.
- [ ] **Step 2: Run** `npm run test:functions`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:functions`, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add server recompute helpers`.

### Task 10: Activity and reference handlers, and their triggers

**Files:** Create `functions/src/handlers.ts`; modify `functions/src/index.ts`; test `functions/test/handlers.test.ts`.

**Interfaces:**

- Consumes: Task 9's helpers.
- Produces:
  - `handleTouchpointWritten(id, before?: Engagement, after?: Engagement)`. If the change is derived-only, return. Otherwise run, in order:
    1. `recomputeTouchpoint`
    2. people
    3. units (from `touchpointEffects` with the new `unitIds`)
    4. projects of the people
    5. action subjects, if the subject changed
    6. the digest row
  - `handleActionWritten(id, before?, after?)`. If the change is derived-only, return. Otherwise run `recomputeAction`, then people, then `recomputeTouchpoint` for `actionEffects().touchpointIds`, then the digest row.
  - `handleLevelHistoryWritten(id, before?, after?)`: the digest row only.
  - `handleStakeholderWritten(id, before?, after?)`:
    - stamps `syncAt` when `needsSyncStamp`
    - on `movedUnit`, creates `crmJobs/{auto}` with `{ kind: 'restampPerson', subjectId: id, state: 'queued', stage: 0, step: 0, processed: 0 }`
  - `handleUnitWritten(id, before?, after?)`: stamps; on `movedParent`, queues `restampUnit`.
  - `handleProjectWritten(id, before?, after?)`: stamps; on `influenceInputsChanged`, runs `recomputeProjects([id])`.
  - `handleQuoteVersionWritten(projectId: string)`: `recomputeProjects([projectId])`.
  - `handleTouchpointTypeWritten(typeId, before?, after?)`: on `meetingFlagChanged`, queues `meetingType` for `typeId`.
  - `functions/src/index.ts` exports one `onDocumentWritten({ document, database: DATABASE_ID, region: REGION, retry: true }, …)` per handler. Each passes `event.params` and `event.data?.before.data()` / `after.data()`. The paths:
    - `engagements/{id}`
    - `actions/{id}`
    - `levelHistory/{id}`
    - `stakeholders/{id}`
    - `clients/{id}`
    - `projects/{id}`
    - `projects/{projectId}/quotes/{groupId}/versions/{versionId}`
    - `configurations/master/touchpointTypes/{typeId}`

- [ ] **Step 1: Write the failing tests.** They call the handlers directly, with before and after objects, after seeding the source documents.
  - **`touchpoint create updates the person, unit and digest`**
  - **`touchpoint derived-only change writes nothing`**: the person starts with `lastTouchpointAt: 'stale'` and still has it afterwards.
  - **`touchpoint delete clears the person's last touched and removes the digest row`**
  - **`touchpoint subject change refreshes its actions' touchpointSubject`**
  - **`completing the last open action clears hasOpenActions and nextStepDueAt`**
  - **`action without an open flag gets one`**
  - **`stakeholder write without syncAt gets stamped`**
  - **`stakeholder unit move queues a restampPerson job`**
  - **`unit parent change queues a restampUnit job`**
  - **`project involvedAt change recomputes influenced`**
  - **`quote version write recomputes approvedRevenue`**
  - **`countsAsMeeting change queues a meetingType job`**
- [ ] **Step 2: Run** `npm run test:functions`. Expected: FAIL.
- [ ] **Step 3: Implement the handlers and the trigger exports.**
- [ ] **Step 4: Run** `npm run test:functions`, then `npm --prefix functions run build`. Expected: PASS, and the build succeeds.
- [ ] **Step 5: Commit** `feat: add crm trigger functions`.

### Task 11: Jobs and the backfill callable

**Files:** Create `functions/src/jobs.ts`; modify `functions/src/index.ts`; test `functions/test/jobs.test.ts`.

**Interfaces:**

- Consumes: Task 5's job steps, Task 7's `isAdminStaff`, and Task 9's helpers.
- Produces:
  - `handleJobWritten(id: string, before?: CrmJob, after?: CrmJob, opts?: { chunkSize?: number }): Promise<void>`
    1. If `!shouldRunJob(before, after)`, return.
    2. Read the stage's next chunk, ordered by document id after `cursor`. The chunk query by job kind:
       - backfill: the whole collection
       - `restampUnit`: `scopeIds array-contains subjectId`
       - `restampPerson`: `stakeholderIds array-contains subjectId`
       - `meetingType`: `typeId == subjectId`
    3. Run the stage task per document. Every `touchpoint` task also recomputes the units its old and new `unitIds` touch.
    4. Write `advanceJob(...)` in a transaction that aborts if the stored `step` no longer equals `after.step`.
    5. On error, set `state: 'failed'` and `error`.
  - `startBackfill(callerEmail: string | undefined, now: string): Promise<{ jobId: string }>`. It throws `HttpsError('permission-denied')` unless the caller's staff record passes `isAdminStaff`.
  - Exports:
    - `onCrmJobWritten`: `onDocumentWritten` on `crmJobs/{id}`, with `timeoutSeconds: 540`.
    - `backfillDerived`: `onCall`, which calls `startBackfill(request.auth?.token.email, new Date().toISOString())`.

- [ ] **Step 1: Write the failing tests.** Since triggers don't fire in tests, a test helper re-reads the job document and calls `handleJobWritten` until the job reaches `done` or `failed` (20 runs at most).
  - **`backfill reaches done and fills derived fields, digests and syncAt`**: two unstamped touchpoints, one open action, one person, one unit and one project.
  - **`restampUnit rewrites scopeIds across several chunks`**: five touchpoints under a moved unit, `chunkSize: 2`.
  - **`a duplicate event for an old step does nothing`**: call twice with the same before and after; `processed` counts once.
  - **`startBackfill rejects a non-admin`**, and **`startBackfill queues a job for an admin`**.
- [ ] **Step 2: Run** `npm run test:functions`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:functions`, then `npm --prefix functions run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: run crm jobs in chunks and add the backfill callable`.

### Task 12: Admin › Maintenance rebuild tool

**Files:**

- Create: `src/services/crmJobs.service.ts`, `src/composables/useCrmBackfill.ts`, `src/components/admin/AdminMaintenanceTab.vue`
- Modify: `src/composables/useAdminData.ts` (`AdminTabId` gains `'maintenance'`), `src/views/AdminView.vue` (the tab, with the `Wrench` icon)

**Interfaces:**

- Consumes: `CrmJob` (Task 5), the `backfillDerived` callable (Task 11), and `functions` (Task 8).
- Produces:
  - In `crmJobs.service.ts`: `startBackfill(): Promise<string>`, through `httpsCallable(functions, 'backfillDerived')`, and `watchJob(id: string, onJob: (job: CrmJob | null) => void, onError: (err: unknown) => void): Unsubscribe`.
  - `useCrmBackfill()` returns `{ job: Ref<CrmJob | null>; starting: Ref<boolean>; start: () => Promise<void> }`. Errors show a toast. The listener stops on unmount.
  - `AdminMaintenanceTab.vue`: an `AppCard` titled "Rebuild CRM data". Its description: "Recalculates last-touched dates, influenced projects, revenue and Insights digests from the source records. Run once after deploying, or to repair." It has an `AppButton`, and shows progress as "Stage {n} of {total} · {processed} records", plus the state.

- [ ] **Step 1: There's no unit test.** The service is a thin callable and listener, and the job logic is covered by Task 11.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Run** `npm run lint:types`. Then start `npm run dev`, sign in as an emulator debug account, and run Admin › Maintenance › Rebuild. Expected: the type check is clean, and the progress line advances to "done".
- [ ] **Step 4: Commit** `feat: add the crm rebuild tool to admin`.

### Task 13: Consumers on derived fields, parity check, README

**Files:**

- Create: `src/utils/derivedParity.ts`
- Test: `src/utils/derivedParity.test.ts`
- Modify:
  - Consumers of `isInfluenced`: `components/crm/pipeline/PipelineTable.vue`, `views/ProjectsView.vue`, `composables/useProjectRelationships.ts`, `composables/useCrmInsights.ts`, `utils/insights.ts`, `utils/orgRollups.ts`, `utils/pipelineFilters.ts`
  - `utils/insights.ts` `medianDaysToFirstMeeting`
  - `src/stores/crm.store.ts`, to run the parity check in emulator mode
  - `README.md`
  - Tests: `utils/insights.test.ts`, `utils/orgRollups.test.ts`, `utils/pipelineFilters.test.ts`

**Interfaces:**

- Consumes: Tasks 2–4.
- Produces:
  - Consumers read `p.influenced` instead of `isInfluenced(p, engagements)`, and `p.approvedRevenue ?? 0` instead of `projectRevenue(p, quotes)`. `PipelineFilterContext` drops `engagements`. `isInfluenced` and `projectRevenue` stay exported, because the server uses them and the pipeline tests cover them.
  - `medianDaysToFirstMeeting` reads each person's `firstTouchpointAt` and `firstMeetingAt`.
  - `checkDerivedParity(data: { clients; stakeholders; projects; engagements; actions; quotes? }, ctx: { index: OrgIndex; isMeetingType: (typeId?: string) => boolean }): ParityMismatch[]`, where `type ParityMismatch = { collection: CrmCollection; id: string; field: string; stored: unknown; expected: unknown }`. It recomputes every derived field from the full arrays with the Task 2–4 functions. `approvedRevenue` is checked only when `quotes` is given.
  - After a load in emulator mode, `crm.store` logs either `logger.info('[crm] derived fields match')` or `logger.warn('[crm] derived field mismatches', count, firstTwenty)`.

- [ ] **Step 1: Write and update the failing tests.**
  - `derivedParity.test.ts`:
    - consistent data gives `[]`
    - a person whose stored `lastTouchpointAt` is wrong gives exactly one mismatch, with `field: 'lastTouchpointAt'`
    - a wrong `approvedRevenue` is ignored when `quotes` is omitted
  - Update fixtures so projects carry `influenced` and people carry the `first*` fields. The `influenced: true` filter, `influencedCount`, `projectsInfluenced` and median-days tests must keep their current expected values.
- [ ] **Step 2: Run** `npm test`. Expected: the new and updated tests FAIL.
- [ ] **Step 3: Implement.** Add a README section, "Cloud Functions", covering:
  - the Blaze plan requirement
  - `npm --prefix functions install`
  - `npm run test:functions`
  - `functions/.env.<projectId>` with `CRM_DATABASE_ID` and `FUNCTIONS_REGION` (set to the database's region)
  - `VITE_FUNCTIONS_REGION`
  - `firebase deploy --only functions,firestore:indexes`
  - running Admin › Maintenance › Rebuild once
  - checking the Functions logs for missing-index errors after that run
- [ ] **Step 4: Run** `npm test` and `npm run lint:types`. Then, on `npm run dev` after a rebuild (Task 12), reload the CRM. Expected: the tests pass; the console shows `[crm] derived fields match`; and pipeline influenced badges and revenue match what they showed before.
- [ ] **Step 5: Commit** in two commits:
  - `feat: read derived crm fields and add the rebuild tool`, with code and tests
  - `docs: document crm cloud functions`, with the README

---

## Phase 2 — Cached reference data

### Task 14: Delta-sync orchestrator

**Files:** Modify `src/utils/referenceSync.ts`; test `src/utils/referenceSync.test.ts`.

**Interfaces:**

- Produces:
  - `SYNC_OVERLAP_MS = 300_000`
  - `deltaCursor(docs: ReadonlyArray<{ syncAt?: number }>, overlapMs = SYNC_OVERLAP_MS): number | null`, which is `null` when no document is stamped.
  - `mergeChanged<T extends { id: string }>(current: readonly T[], changed: readonly T[], removedIds: readonly string[] = []): T[]`, which replaces by id in place, appends new records, and drops removed ones.
  - `type ReferenceSource<T> = { readCached(): Promise<T[]>; readAll(): Promise<T[]>; countOnServer(): Promise<number>; listenChanged(sinceMs: number, onChange: (changed: T[], removedIds: string[]) => void, onError: (err: unknown) => void): () => void }`
  - `type ReferenceSink<T> = { replace(docs: T[]): void; merge(changed: T[], removedIds: string[]): void; count(): number }`
  - `startReferenceSync<T extends { id: string; syncAt?: number }>(source: ReferenceSource<T>, sink: ReferenceSink<T>, onError: (err: unknown) => void): { ready: Promise<void>; settled: Promise<{ cached: number; changed: number; resynced: boolean }>; stop: () => void }`
- `startReferenceSync` runs in this order:
  1. Read the cache. If it isn't empty, `replace` and resolve `ready`. Otherwise `readAll`, `replace`, and resolve `ready`.
  2. Listen from `deltaCursor` (or `0`), passing each callback to `merge`.
  3. After the first callback, compare `countOnServer()` with `sink.count()`. On a mismatch, `readAll` and `replace`.
  4. Resolve `settled`.

- [ ] **Step 1: Write the failing tests,** using a fake source and a sink backed by `mergeChanged`:
  - **`emits cached docs first, then merges changes from the listener`**
  - **`reads everything from the server when the cache is empty`**
  - **`listens from the newest cached syncAt less the overlap`**, asserting `sinceMs === 10_000_000 - SYNC_OVERLAP_MS`
  - **`re-reads in full when the server count differs`**: 3 cached, a count of 2; the final sink holds the server's 2
  - **`does not re-read when counts match`**
  - **`merge keeps records the sink already holds`**: an optimistic record added to the sink survives a listener callback that doesn't include it
  - **`applies removals from the listener`**
  - **`stop() unsubscribes`**
  - Unit tests for `deltaCursor` and `mergeChanged`
- [ ] **Step 2: Run** `npx vitest run src/utils/referenceSync.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add reference delta sync`.

### Task 15: Persistent cache, Firestore sources and sign-out clearing

**Files:**

- Create: `src/services/referenceSync.service.ts`
- Modify: `src/lib/firebase.ts`, `src/stores/auth.store.ts`

**Interfaces:**

- Produces:
  - `db` from `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: CACHE_SIZE_UNLIMITED }) }, databaseId)`. Under the emulators the database id is omitted. A `globalThis` flag makes HMR fall back to `getFirestore`.
  - `clearLocalCache(): Promise<void>`, which calls `terminate(db)` and then `clearIndexedDbPersistence(db)`.
  - `auth.store` `logout` signs out, calls `clearLocalCache()`, then `window.location.reload()`.
  - `referenceSource<T extends { id: string; syncAt?: number }>(name: ReferenceCollection): ReferenceSource<T>`:
    - `getDocsFromCache` (an error counts as an empty cache)
    - `getDocs`
    - `getCountFromServer`
    - `onSnapshot(query(collection, where('syncAt', '>', Timestamp.fromMillis(sinceMs))))`, forwarding `docChanges()`: added and modified as changed, removed as removed ids
    - Every record maps `syncAt` through `syncAtMillis`.
  - `getReferenceRecord<T>(name: ReferenceCollection, id: string): Promise<T | undefined>`

- [ ] **Step 1: There's no unit test for these thin adapters.** Task 19 verifies them end to end.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Run** `npm run lint:types` and `npm test`. Expected: clean (apart from the known `ProjectDetailView.vue` errors) and PASS.
- [ ] **Step 4: Commit** `feat: cache firestore locally and clear it on sign-out`.

### Task 16: Reference tier in `crm.store`; stop loading quotes

**Files:** Modify `src/stores/crm.store.ts`.

**Interfaces:**

- Consumes: Tasks 14 and 15.
- Produces:
  - `clients`, `stakeholders` and `projects` become `shallowRef`s.
  - `ensureLoaded()` starts the three reference syncs once, and awaits their `ready` alongside the activity `refresh()`.
  - `refresh()` now loads only `engagements`, `actions`, `levelHistory` and the config lists. It keeps the 60-second staleness, which applies to activity only until phases 3–6.
  - `quotes` is removed from state and from `refresh()`.
  - Each `settled` result logs `logger.info('[crm] <name>: <cached> cached, <changed> changed<, re-read in full>')`.
  - The store's own saves keep using `upsert`, through the sink's `merge`.
  - `invalidate()` is unchanged.

- [ ] **Step 1: There's no new unit test.** The sync logic is covered by Task 14; this task is wiring, checked by the type check and Task 19.
- [ ] **Step 2: Implement.** Grep for `crmStore.quotes`, and for `quotes` destructured from the store; Task 13 left none. The parity check now runs without `quotes`.
- [ ] **Step 3: Run** `npm run lint:types` and `npm test`. Expected: clean and PASS.
- [ ] **Step 4: Commit** `feat: serve crm reference data from the synced cache`.

### Task 17: Linked pages before the cache is filled

**Files:**

- Create: `src/composables/useReferenceRecord.ts`
- Modify: `src/composables/useStakeholderDetail.ts`, `src/composables/useOrganisationDetail.ts`, `src/views/crm/StakeholderDetailView.vue`, `src/views/crm/OrganisationDetailView.vue`

**Interfaces:**

- Produces:
  - `useReferenceRecord<T extends { id: string }>(name: ReferenceCollection, id: Ref<string>, fromStore: () => T | undefined, storeLoaded: () => boolean): { record: ComputedRef<T | undefined> }`. It prefers the store's record. While the store isn't loaded and doesn't hold the record, it fetches the record once with `getReferenceRecord`.
  - `useStakeholderDetail` and `useOrganisationDetail` build their `stakeholder` and `unit` from it.
  - The two views show the loading screen only while there is no record and the store isn't loaded. "Not found" appears only once the store has loaded.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run lint:types`. Expected: clean.
- [ ] **Step 3: Manual check (Task 19, step 4).**
- [ ] **Step 4: Commit** `feat: show linked crm pages before the cache fills`.

### Task 18: Cap rendered picker options

**Files:**

- Create: `src/utils/selectOptions.ts`
- Modify: `src/components/shared/ui/AppSelectBase.vue`
- Test: `src/utils/selectOptions.test.ts`

**Interfaces:**

- Produces:
  - `PICKER_RENDER_LIMIT = 50`
  - `limitOptions<T>(options: readonly T[], limit = PICKER_RENDER_LIMIT): { shown: T[]; hidden: number }`
  - When `searchable`, `AppSelectBase` renders `shown`. When `hidden > 0`, it adds a muted line: "Showing 50 of {total}. Type to narrow the list." Keyboard highlighting indexes into `shown`.

- [ ] **Step 1: Write the failing tests.** 120 options give 50 shown and 70 hidden; 10 options give 10 shown and 0 hidden.
- [ ] **Step 2: Run** `npx vitest run src/utils/selectOptions.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `npm run lint:types`. Expected: PASS and clean.
- [ ] **Step 5: Commit** `feat: cap rendered options in searchable pickers`.

### Task 19: End-to-end check on the emulators

- [ ] **Step 1:** `npm run dev`. Sign in as an emulator debug account. If the emulator data predates Task 10, run Admin › Maintenance › Rebuild.
- [ ] **Step 2:** Open People and reload. Expected: the console shows `[crm] stakeholders: N cached, 0 changed`, with no "re-read in full".
- [ ] **Step 3:** Open a second tab and edit a person there. Expected: the first tab shows the change within a few seconds. Close the first tab, edit again in the second, and confirm the second still updates.
- [ ] **Step 4:** In DevTools, clear site data, then open a person page directly by URL. Expected: the header appears before the People list has loaded.
- [ ] **Step 5:** Delete a person in the emulator UI (`http://127.0.0.1:4000/firestore`), then reload. Expected: `re-read in full` is logged, and the person is gone.
- [ ] **Step 6:** Sign out and sign back in. Expected: the next load logs a full read, because the cache was cleared.
- [ ] **Step 7:** Run `npm test`, `npm run test:functions` (with dev stopped) and `npm run lint:types`. Expected: all pass, with type errors only in `ProjectDetailView.vue`.
- [ ] **Step 8:** Check `docs/crm-data-reference.md` against the code. Expected:
  - every export in `functions/src/index.ts` is listed
  - every index in `firestore.indexes.json` is listed
  - every field in `TRIGGER_OWNED_FIELDS` is listed with its owner
  - the reads and caching sections describe the phase 2 store

  Fix any gap in a `docs:` commit.
