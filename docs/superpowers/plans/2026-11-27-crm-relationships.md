# CRM Relationships & Configurable Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat client list with a people + organisation-tree relationship tracker (tags, scoring, touchpoints, opportunities, insights), built on a generic admin-managed configuration engine so nothing company-specific is hardcoded.

**Architecture:** A registry-driven config-list engine (`configurations/master/{listKey}`) plus settings docs (`configurations/master/settings/{key}`) feeds every CRM picker and label. CRM records (organisation tree on `clients`, `stakeholders`, `opportunities`, `engagements`) load into one `crm.store`; all logic (tree, roll-ups, scoring, cadence, filters, insights, denormalisation planning) lives in pure, unit-tested `src/utils/*` modules, and `crm.service` orchestrates writes through `IDataProvider`. Views are thin.

**Tech Stack:** Vue 3.5 (`<script setup lang="ts">`), Vue Router 5, Pinia 3, Tailwind 4, Firebase 12 (Firestore), chart.js + vue-chartjs, lucide-vue-next, Vitest (new, dev only).

**Spec:** `docs/superpowers/specs/2026-11-27-crm-relationships-design.md` — read it alongside this plan; section numbers below (§) refer to it.

## Global Constraints

- SFC block order `template → script setup → style`; `ref()` over `reactive()`; extract a composable when a component script exceeds 50 lines; Pinia setup stores named `*.store.ts`, destructure with `storeToRefs()`; routes use dynamic imports.
- No `console.*` — use `logger` from `src/utils/logger.ts`. Every async failure shows a toast/banner (`useToastStore`).
- 1-line JSDoc on every exported function, composable, store action.
- Tailwind logical properties only (`ms-`, `pe-`, `text-start`, `border-s`); repeated utility chains become `@layer components` classes in `src/assets/main.css`; motion guarded with `motion-safe:`.
- Icons: lucide-vue-next via `src/constants/icons.ts`; colours only from `UiColor` (`src/components/shared/ui/uiColors.ts`).
- Interactive icons, chips, cards, tree nodes and score dots get subtle hover/focus micro-interactions using the shared `@layer components` motion classes from Task 7 (`.motion-icon-pop`, `.motion-icon-wiggle`, `.motion-lift`, `.motion-chevron`), all `motion-safe:`-guarded and ≤ 200 ms (user request, 2026-11-27).
- **No company-specific names or numbers in code.** Seed data uses fictional, generic names only (no real organisations or people).
- New code formats money/dates only through `src/utils/format.ts` (GBP, en-GB).
- All persistence through `IDataProvider` (`src/services/types.ts`) → `FirebaseDataProvider` using `handleCommand` / `sanitizeRecord` / `commitChunkedOps`.
- Firestore paths: config lists `configurations/master/{listKey}`; settings `configurations/master/settings/{crm|scoringModel}`; scores `stakeholders/{id}/scores`, `clients/{id}/scores`; stage history `stakeholders/{id}/stageHistory`.
- Dates are ISO `YYYY-MM-DD` for calendar fields (`date`, `dueDate`, `involvedAt`) and full ISO timestamps for audit fields (`createdAt`, `updatedAt`, `scoredAt`, `changedAt`); parse calendar fields with `parseLocalDate`.
- Tests: Vitest, pure `src/**/*.test.ts` only, colocated next to the module. The verification commands in this plan (`npm run test`, `npm run lint:types`, `npm run lint`, `npm run build`) are explicitly requested by the plan.
- Permissions: no rule changes. Existing page gating stays; new Admin tabs gate on a new admin action `manage_config`.
- Commits: conventional prefixes (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), under the user's git identity, no AI attribution or co-author trailers.

## Review Focus

1. **Deep trees and moves** — hundreds of units, 6+ levels, a unit moved under its own descendant, an orphaned `parentId`: pickers, breadcrumbs and roll-ups must terminate and the move must be refused. (Task 8 tests: `wouldCreateCycle` on a deep chain, orphan treated as root, `ancestorsOf` stops on a corrupt cycle.)
2. **Archived or missing config references** — a record pointing at an archived stage/tag/unit type or a deleted id must still render a label ("Name (archived)" / "Unknown") and stay selectable as its current value. (Task 3 tests: `resolveConfigLabel`, `activeItems` keepId.)
3. **Calendar-date boundaries** — a next step due today is not overdue until tomorrow; period ranges include their whole last day. (Task 16 `periodRange` tests; Task 18 `isOverdue` tests.)
4. **Sparse records** — people with no score, stage, cadence or touchpoints; scoring model with no organisation dimensions; opportunity with no stakeholders: counts treat them as "unscored"/"never touched", never `NaN`. (Task 9 `compositeTotal` undefined; Task 18 `recencyRatio`/`isInactive` never-touched; Task 23 empty-median `null`.)
5. **Ambiguous names** — two "Finance" departments under different parents, diacritics and stray whitespace in search: results and pickers disambiguate by path. (Task 8 `buildOrgOptions` subLabel; Task 15 `searchCrm` normalisation tests.)

---

## Phase 1 — Foundation

### Task 1: Vitest and shared formatters

**Files:**

- Modify: `package.json` (devDependency `vitest`, scripts)
- Create: `vitest.config.ts`
- Create: `src/utils/format.ts`, `src/utils/format.test.ts`

**Interfaces:**

- Produces: `formatCurrency(value: number, options?: { compact?: boolean; decimals?: number }): string`; `formatDate(isoDate: string, options?: { withYear?: boolean }): string`; `formatRelativeDays(isoDate: string | undefined, now: Date): string`.

- [ ] **Step 1: Install Vitest and add scripts**

Run: `npm install -D vitest@latest` (must support Vite ^8). Add scripts `"test": "vitest run"` and `"test:watch": "vitest"`. Create `vitest.config.ts` (standalone — do not reuse `vite.config.ts` plugins): `resolve.alias['@'] = path.resolve(__dirname, 'src')`, `test.environment = 'node'`, `test.include = ['src/**/*.test.ts']`.

- [ ] **Step 2: Write the failing tests** in `src/utils/format.test.ts`

```ts
describe('formatCurrency', () => {
  it('rounds to whole pounds by default', () => expect(formatCurrency(1234.5)).toBe('£1,235'));
  it('honours decimals', () => expect(formatCurrency(1234.5, { decimals: 2 })).toBe('£1,234.50'));
  it('compacts large values', () =>
    expect(formatCurrency(1250000, { compact: true })).toBe('£1.3M'));
  it('formats negatives', () => expect(formatCurrency(-50)).toBe('-£50'));
});
describe('formatDate', () => {
  it('formats a calendar date in en-GB', () =>
    expect(formatDate('2026-04-14')).toBe('14 Apr 2026'));
  it('omits the year on request', () =>
    expect(formatDate('2026-04-14', { withYear: false })).toBe('14 Apr'));
});
describe('formatRelativeDays', () => {
  const now = new Date(2026, 10, 27, 15, 0);
  it('handles missing', () => expect(formatRelativeDays(undefined, now)).toBe('Never'));
  it('handles today', () => expect(formatRelativeDays('2026-11-27', now)).toBe('Today'));
  it('handles yesterday', () => expect(formatRelativeDays('2026-11-26', now)).toBe('Yesterday'));
  it('counts days', () => expect(formatRelativeDays('2026-11-22', now)).toBe('5 days ago'));
  it('accepts timestamps', () =>
    expect(formatRelativeDays('2026-11-20T09:00:00.000Z', now)).toBe('7 days ago'));
});
```

- [ ] **Step 3: Run to verify failure** — `npm run test -- src/utils/format.test.ts` → FAIL (module not found).
- [ ] **Step 4: Implement `src/utils/format.ts`** — single module constants `LOCALE = 'en-GB'`, `CURRENCY = 'GBP'`; `Intl.NumberFormat` (`notation: 'compact', maximumFractionDigits: 1` when compact); calendar strings via `parseLocalDate`, timestamps via `new Date`; day difference via `diffCalendarDays` from `src/utils/date.ts`.
- [ ] **Step 5: Run to verify pass** — same command → PASS.
- [ ] **Step 6: Commit** — `git add package.json package-lock.json vitest.config.ts src/utils/format.ts src/utils/format.test.ts` → `chore: add vitest and shared currency/date formatters`

### Task 2: Gate debug logins

**Files:**

- Modify: `src/views/LoginView.vue` (debug section ~L69-100, `handleDebugLogin` ~L329)
- Modify: `src/components/admin/DevOverlay.vue` (~L126)
- Modify: `src/vite-env.d.ts`, `.env.example`, `README.md`

- [ ] **Step 1:** Add `readonly VITE_DEBUG_ACCOUNT_PASSWORD?: string` to `ImportMetaEnv` in `src/vite-env.d.ts`; add `VITE_DEBUG_ACCOUNT_PASSWORD=` (empty) to `.env.example`.
- [ ] **Step 2:** In `LoginView.vue` replace the literal password with `import.meta.env.VITE_DEBUG_ACCOUNT_PASSWORD`; add `const showDebugAccounts = import.meta.env.DEV && Boolean(import.meta.env.VITE_DEBUG_ACCOUNT_PASSWORD)` and `v-if="showDebugAccounts"` on the "Debug Accounts" block; `handleDebugLogin` returns early when not shown. Same replacement in `DevOverlay.vue`.
- [ ] **Step 3:** README: document the variable under local development ("debug accounts appear only in `npm run dev` when set").
- [ ] **Step 4: Verify** — `npm run lint:types` → exit 0; `grep -rn "AgencyOS2026" src` → no matches.
- [ ] **Step 5: Commit** — `fix: restrict debug login accounts to dev builds with env password`

### Task 3: Config types, list registry, icon registry

**Files:**

- Create: `src/types/config.ts`, `src/config/configLists.ts`, `src/constants/icons.ts`, `src/utils/configItems.ts`
- Test: `src/config/configLists.test.ts`, `src/utils/configItems.test.ts`
- Modify: `src/types/index.ts` (re-export `./config`)

**Interfaces:**

- Produces (types): `ConfigItem` (spec §6.1 shape); `ConfigListKey = 'organisationUnitTypes' | 'markets' | 'archetypes' | 'leadershipLevels' | 'touchpointTypes' | 'journeyStages' | 'opportunityStages' | 'playbookSections' | 'tagGroups' | 'tags'`; `ConfigAttrType = 'text' | 'number' | 'boolean' | 'select' | 'multiselect'`; `ConfigAttrDefinition = { key: string; label: string; type: ConfigAttrType; options?: { value: string; label: string }[]; default?: string | number | boolean | string[] }`; `ConfigListDefinition = { key: ConfigListKey; label: string; area: 'CRM' | 'Shared'; description?: string; ordered: boolean; fields: { color?: boolean; icon?: boolean; description?: boolean }; parent?: { list: ConfigListKey; label: string; required: boolean }; categories?: { value: string; label: string }[]; attrs: ConfigAttrDefinition[] }`; `TaggableEntity = 'stakeholder' | 'organisation' | 'opportunity' | 'touchpoint'`; `TagAlertLevel = 'none' | 'info' | 'warning' | 'danger'`; `CrmSettings = { inactiveAfterDays: number; rescoreAfterDays: number; externalRefLabel: string; organisationLabel: string }`; `SettingsDocs = { crm: CrmSettings }` (Task 9 adds `scoringModel`); `SettingsDocKey = keyof SettingsDocs`.
- Produces (registry): `CONFIG_LISTS: Record<ConfigListKey, ConfigListDefinition>`; `CONFIG_LIST_KEYS: ConfigListKey[]`; `getConfigListDefinition(key: ConfigListKey): ConfigListDefinition`.
- Produces (icons): `ICONS` (const map kebab-case key → Lucide component); `type IconKey = keyof typeof ICONS`; `getIcon(key?: string): Component` (fallback `Tag`).
- Produces (helpers): `sortConfigItems(items: ConfigItem[], ordered: boolean): ConfigItem[]`; `activeItems(items: ConfigItem[], keepId?: string): ConfigItem[]`; `findDuplicateByName(items: ConfigItem[], name: string, excludeId?: string): ConfigItem | undefined` (case/whitespace-insensitive); `resolveConfigLabel(lookup: Map<string, ConfigItem>, id?: string): { label: string; archived: boolean; missing: boolean }`; `nextOrder(items: ConfigItem[]): number`; `readAttr<T>(item: ConfigItem, def: ConfigListDefinition, key: string): T` (falls back to the attr's `default`).

Registry content (spec §6.1 table): `tagGroups.attrs` = `selection` select `single|multi` default `'multi'`, `appliesTo` multiselect of the four `TaggableEntity` values default all; `tags.parent` = `{ list: 'tagGroups', label: 'Group', required: true }`, `tags.attrs` = `featured` boolean default `false`, `alertLevel` select default `'none'`, `alertMessage` text; `opportunityStages.categories` = open/won/lost; `touchpointTypes.attrs` = `countsAsIntroduction`, `countsAsMeeting` boolean default `false`. Icons must include at least: `star, shield, shield-alert, ban, eye, flag, thumbs-up, thumbs-down, building, building-2, landmark, network, users, user, handshake, phone, video, mail, presentation, calendar, file-text, link, target, sparkles, crown, alert-triangle, lock, globe, tag`.

- [ ] **Step 1: Write failing tests**

```ts
// configLists.test.ts
it('defines every key exactly once', () => {
  expect(CONFIG_LIST_KEYS).toHaveLength(10);
  for (const key of CONFIG_LIST_KEYS) expect(CONFIG_LISTS[key].key).toBe(key);
});
it('parents tags to tag groups', () =>
  expect(CONFIG_LISTS.tags.parent).toEqual({ list: 'tagGroups', label: 'Group', required: true }));
it('maps opportunity stages to fixed categories', () =>
  expect(CONFIG_LISTS.opportunityStages.categories?.map((c) => c.value)).toEqual([
    'open',
    'won',
    'lost',
  ]));
it('only references registered icons in defaults', () => expect(getIcon('nope')).toBe(ICONS.tag));

// configItems.test.ts
const a = { id: 'a', name: 'Beta', order: 2 },
  b = { id: 'b', name: 'Alpha', order: 2 },
  c = { id: 'c', name: 'Zed', order: 1, archived: true };
it('sorts by order then name when ordered', () =>
  expect(sortConfigItems([a, b, c], true).map((i) => i.id)).toEqual(['c', 'b', 'a']));
it('sorts by name when unordered', () =>
  expect(sortConfigItems([a, b, c], false).map((i) => i.id)).toEqual(['b', 'a', 'c']));
it('hides archived but keeps the current value', () => {
  expect(activeItems([a, c]).map((i) => i.id)).toEqual(['a']);
  expect(activeItems([a, c], 'c').map((i) => i.id)).toEqual(['a', 'c']);
});
it('finds duplicates ignoring case and spaces', () =>
  expect(findDuplicateByName([a], '  beta ')?.id).toBe('a'));
it('ignores the item being edited', () =>
  expect(findDuplicateByName([a], 'Beta', 'a')).toBeUndefined());
it('labels archived and missing references', () => {
  const lookup = new Map([[c.id, c]]);
  expect(resolveConfigLabel(lookup, 'c')).toEqual({
    label: 'Zed (archived)',
    archived: true,
    missing: false,
  });
  expect(resolveConfigLabel(lookup, 'x')).toEqual({
    label: 'Unknown',
    archived: false,
    missing: true,
  });
  expect(resolveConfigLabel(lookup, undefined)).toEqual({
    label: '—',
    archived: false,
    missing: true,
  });
});
it('appends order after the max', () => expect(nextOrder([a, c])).toBe(3));
```

- [ ] **Step 2:** `npm run test -- src/config src/utils/configItems.test.ts` → FAIL.
- [ ] **Step 3:** Implement the four modules per Interfaces; `defineConfigList` is an identity helper for typing.
- [ ] **Step 4:** Same command → PASS; `npm run lint:types` → exit 0.
- [ ] **Step 5: Commit** — `feat: add config list registry, item helpers and curated icon set`

### Task 4: Tag utilities

**Files:**

- Create: `src/utils/tags.ts`, `src/utils/tags.test.ts`

**Interfaces:**

- Consumes: `ConfigItem`, `TaggableEntity`, `readAttr`, `CONFIG_LISTS` (Task 3).
- Produces: `TagContext = { tags: Map<string, ConfigItem>; groups: Map<string, ConfigItem> }`; `TagAlert = { tagId: string; tagName: string; level: 'info' | 'warning' | 'danger'; message: string }`; `tagsApplicableTo(entity: TaggableEntity, ctx: TagContext, keepIds?: string[]): ConfigItem[]` (non-archived tags in non-archived groups whose `appliesTo` includes entity, plus `keepIds`; sorted group order, then tag order); `toggleTag(currentIds: string[], tagId: string, ctx: TagContext): string[]`; `featuredTagIds(ids: string[], ctx: TagContext): string[]`; `collectTagAlerts(tagIds: string[], ctx: TagContext): TagAlert[]` (dedupe by tag, drop `none`, sort danger → warning → info, message falls back to tag name); `hasDangerAlert(alerts: TagAlert[]): boolean`.

- [ ] **Step 1: Write failing tests** — fixture: group `risk` (single, appliesTo `['organisation','stakeholder']`), group `markers` (multi, appliesTo `['stakeholder']`), group `old` archived; tags `restricted` (risk, alertLevel `warning`, message "Approval needed"), `nogo` (risk, `danger`, no message), `key` (markers, featured), `legacy` (old).

```ts
it('filters by entity and archived groups', () =>
  expect(tagsApplicableTo('organisation', ctx).map((t) => t.id)).toEqual(['restricted', 'nogo']));
it('keeps a current tag from an archived group', () =>
  expect(tagsApplicableTo('stakeholder', ctx, ['legacy']).map((t) => t.id)).toContain('legacy'));
it('replaces within a single-select group', () =>
  expect(toggleTag(['restricted', 'key'], 'nogo', ctx)).toEqual(['key', 'nogo']));
it('adds within a multi-select group', () => expect(toggleTag([], 'key', ctx)).toEqual(['key']));
it('removes an already selected tag', () => expect(toggleTag(['key'], 'key', ctx)).toEqual([]));
it('returns featured only', () =>
  expect(featuredTagIds(['restricted', 'key'], ctx)).toEqual(['key']));
it('orders and dedupes alerts', () =>
  expect(collectTagAlerts(['restricted', 'nogo', 'restricted', 'missing'], ctx)).toEqual([
    { tagId: 'nogo', tagName: 'No-go', level: 'danger', message: 'No-go' },
    { tagId: 'restricted', tagName: 'Restricted', level: 'warning', message: 'Approval needed' },
  ]));
```

- [ ] **Step 2:** `npm run test -- src/utils/tags.test.ts` → FAIL. **Step 3:** implement. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat: add tag applicability, selection and alert utilities`

### Task 5: Config and settings persistence, stores

**Files:**

- Modify: `src/services/types.ts` (`IDataProvider`, `SeedDataset`), `src/services/firebase.service.ts` (new methods; `wipeDatabase` config keys; `seedDatabase`)
- Create: `src/config/defaults.ts`, `src/stores/configLists.store.ts`, `src/stores/settings.store.ts`

**Interfaces:**

- Consumes: Task 3 types and `CONFIG_LIST_KEYS`.
- Produces (`IDataProvider`): `getConfigList(key: ConfigListKey): Promise<ConfigItem[]>`; `saveConfigItem(key: ConfigListKey, item: ConfigItem): Promise<ConfigItem>` (set, overwrite); `archiveConfigItem(key: ConfigListKey, id: string, archived: boolean): Promise<void>`; `reorderConfigList(key: ConfigListKey, orderedIds: string[]): Promise<void>` (one chunked batch, `order = index + 1`); `getSettingsDoc<K extends SettingsDocKey>(key: K): Promise<SettingsDocs[K] | undefined>`; `saveSettingsDoc<K extends SettingsDocKey>(key: K, value: SettingsDocs[K]): Promise<void>`.
- Produces (`SeedDataset`): `CONFIG_LISTS?: Partial<Record<ConfigListKey, ConfigItem[]>>`; `SETTINGS?: Partial<SettingsDocs>`.
- Produces: `DEFAULT_CRM_SETTINGS: CrmSettings = { inactiveAfterDays: 60, rescoreAfterDays: 30, externalRefLabel: 'CRM ID', organisationLabel: 'Organisation' }`.
- Produces (`useConfigListsStore`): `ensureLoaded(): Promise<void>`; `refresh(key?: ConfigListKey): Promise<void>`; `items(key: ConfigListKey, opts?: { includeArchived?: boolean; keepId?: string }): ConfigItem[]` (sorted via `sortConfigItems`); `lookup(key: ConfigListKey): Map<string, ConfigItem>`; `save(key, item): Promise<{ ok: boolean; error?: string }>`; `setArchived(key, id, archived): Promise<{ ok: boolean; error?: string }>`; `reorder(key, orderedIds): Promise<{ ok: boolean; error?: string }>`; `isLoaded: Ref<boolean>`.
- Produces (`useSettingsStore`): `crm: Ref<CrmSettings>` (stored doc merged over defaults); `ensureLoaded()`; `saveCrm(value: CrmSettings): Promise<{ ok: boolean; error?: string }>`.

- [ ] **Step 1:** Add the `IDataProvider` methods and `SeedDataset` fields; implement in `FirebaseDataProvider` under a `// --- Config lists & settings ---` section using `collection(db, 'configurations', 'master', key)` and `doc(db, 'configurations', 'master', 'settings', key)`.
- [ ] **Step 2:** `wipeDatabase`: `configSubCollections` becomes `[...existing, ...CONFIG_LIST_KEYS, 'settings']`. `seedDatabase`: push each `CONFIG_LISTS[key]` item to its sub-collection and each `SETTINGS[key]` to its settings doc.
- [ ] **Step 3:** Implement both stores (setup syntax, errors → `logger.error` + `toastStore.error`, returning `{ ok:false, error }`).
- [ ] **Step 4: Verify** — `npm run lint:types` → exit 0.
- [ ] **Step 5: Commit** — `feat: persist config lists and settings documents with Pinia stores`

### Task 6: Admin Lists and Settings tabs

**Files:**

- Modify: `src/constants/permissions.ts` (admin `availableActions` + `'manage_config'`), `src/data/initialData.ts` (admin permission grants `manage_config: true`), `src/composables/useAdminData.ts` (`AdminTabId` + `'lists' | 'settings'`, `canManageConfig`), `src/views/AdminView.vue` (tabs)
- Create: `src/components/admin/config/AdminListsTab.vue`, `src/components/admin/config/AdminConfigItemModal.vue`, `src/composables/useConfigListEditor.ts`, `src/components/admin/config/AdminSettingsTab.vue`, `src/components/shared/ui/AppIconPicker.vue`, `src/components/shared/ui/AppColorPicker.vue`

**Interfaces:**

- Consumes: Task 3 registry/helpers, Task 5 stores.
- Produces: `useConfigListEditor(listKey: Ref<ConfigListKey>)` → `{ definition: ComputedRef<ConfigListDefinition>; rows: ComputedRef<ConfigItem[]>; processing: Ref<boolean>; save(draft: ConfigItem): Promise<{ ok: boolean; error?: string }>; move(id: string, direction: -1 | 1): Promise<void>; toggleArchived(item: ConfigItem): Promise<void> }`. `AppIconPicker` (`modelValue?: IconKey`, emits `update:modelValue`); `AppColorPicker` (`modelValue?: UiColor`, emits `update:modelValue`).

Behaviour: duplicate guard per list (for `tags`, per parent group) via `findDuplicateByName`; saving a name matching an archived item restores it instead (mirror `AdminSectorsTab.saveSector`). `AdminConfigItemModal` renders fields from the definition: name, description, colour, icon, parent select (from `definition.parent.list`), category select, one control per attr type. `AdminListsTab` left pane groups lists by `area`, right pane table with up/down (ordered lists), edit, archive/restore; honours `showArchived` and `canManage` props. `AdminSettingsTab`: CRM section form for `CrmSettings`; days are integers 1–365, labels non-empty; inline errors.

- [ ] **Step 1:** Permissions + `useAdminData` + `AdminView` tab wiring (icons from lucide: `List`, `Settings`).
- [ ] **Step 2:** `useConfigListEditor` + pickers + modal + Lists tab.
- [ ] **Step 3:** Settings tab.
- [ ] **Step 4: Verify** — `npm run lint:types` → exit 0. Manual (`npm run dev`, Admin): add "Test market", rename, reorder two items, archive, toggle "show archived", re-add same name → restores; change `inactiveAfterDays`, reload page → persisted.
- [ ] **Step 5: Commit** — `feat: add generic admin editor for config lists and CRM settings`

### Task 7: Tag display and picker components

**Files:**

- Create: `src/components/shared/tags/AppTagChip.vue`, `AppTagIcons.vue`, `AppTagAlerts.vue`, `AppTagPicker.vue`, `src/composables/useTagContext.ts`
- Modify: `src/assets/main.css` (`.tag-chip` component class; shared motion classes: `.motion-icon-pop` — icon scales to 1.15 on parent `group-hover`/`group-focus-visible`; `.motion-icon-wiggle` — short ±8° rotate keyframe on `group-hover`; `.motion-lift` — `-translate-y-0.5` + shadow on hover; `.motion-chevron` — rotate 90° when `[aria-expanded=true]`; every rule inside `motion-safe:` / `@media (prefers-reduced-motion: no-preference)`, duration ≤ 200 ms)

**Interfaces:**

- Consumes: Task 4 utils, `useConfigListsStore`.
- Produces: `useTagContext(): ComputedRef<TagContext>`; `AppTagChip` props `{ tag: ConfigItem; removable?: boolean }` emits `remove`; `AppTagIcons` props `{ tagIds: string[]; size?: 'sm' | 'md' }` (featured only, each with accessible name); `AppTagAlerts` props `{ tagIds: string[] }` (banner per alert, `role="alert"` for danger); `AppTagPicker` props `{ entity: TaggableEntity; modelValue: string[]; label?: string }` emits `update:modelValue` (grouped by tag group, single-select groups behave as radios via `toggleTag`).

- [ ] **Step 1:** Implement composable and four components.
- [ ] **Step 2: Verify** — `npm run lint` → exit 0.
- [ ] **Step 3: Commit** — `feat: add tag chip, icon, alert and picker components`

## Phase 2 — Data model

### Task 8: CRM types (additive) and organisation tree utilities

**Files:**

- Create: `src/types/crm.ts`, `src/utils/orgTree.ts`, `src/utils/orgTree.test.ts`
- Modify: `src/types/index.ts`

**Interfaces:**

- Produces (types, `crm.ts`): `OrganisationRelationship = 'external' | 'internal'`; `ContactCadence`, `StakeholderConnectionType`, `ResourceLink`, `Stakeholder`, `Opportunity`, `OpportunityStrategicValue` exactly as spec §7.2/§7.4; `NextStep = { text: string; dueDate: string; ownerId: string; completedAt?: string }`; `RoleHistoryEntry = { clientId: string; jobTitle?: string; until: string }`; `StageHistoryEntry = { id: string; stakeholderId: string; fromStageId?: string; toStageId: string; changedAt: string; changedBy: string; touchpointId?: string }`; `ScoreSnapshot` (spec §8).
- Modifies (additive only — tightened in Task 26): `Client` gains optional `parentId`, `unitTypeId`, `relationship`, `marketId`, `regionId`, `tagIds: string[]`, `latestScore`, `archived`, `createdAt`, `updatedAt`; `type` and `contacts` become optional and `@deprecated`. `Engagement` gains optional `typeId`, `stakeholderIds`, `opportunityIds`, `nextStep: NextStep`, `stageChanges`, `links`, `alertAcknowledged`, `createdAt`, `createdBy`, `updatedAt`; `type` and `actionItems` become optional and `@deprecated`.
- Produces (`orgTree.ts`): `OrgIndex = { byId: Map<string, Client>; children: Map<string | null, Client[]> }`; `buildOrgIndex(clients: Client[]): OrgIndex` (children sorted by name; unknown `parentId` ⇒ root); `ancestorsOf(id: string, index: OrgIndex): Client[]` (root first, excludes self, stops if a cycle is met); `pathOf(id: string, index: OrgIndex, separator = ' › '): string`; `descendantIdsOf(id: string, index: OrgIndex, opts?: { includeArchived?: boolean }): Set<string>` (includes self); `rootOf(id, index): Client | undefined`; `resolveRelationship(id, index): OrganisationRelationship` (root's value, default `'external'`); `resolveInherited(id: string, field: 'sectorId' | 'marketId' | 'regionId', index): { value?: string; inheritedFromId?: string }`; `wouldCreateCycle(unitId: string, newParentId: string | undefined, index): boolean`; `lowestCommonAncestor(ids: string[], index): string | undefined`; `filterTreeIds(query: string, index): Set<string>` (matches + their ancestors; empty query ⇒ all ids); `buildOrgOptions(index, opts?: { includeArchived?: boolean; keepId?: string; excludeSubtreeOf?: string; relationship?: OrganisationRelationship }): SelectOption[]` (`id`, `label` = name, `subLabel` = ancestors path or `undefined` for roots, sorted by full path); `findDuplicateSibling(name: string, parentId: string | undefined, index, excludeId?: string): Client | undefined`.

- [ ] **Step 1: Write failing tests** — fixture: `grp` "Acme Group" (internal, sectorId `s1`) › `uk` "Acme UK" › `water` "Water" › `flood` "Flood Resilience"; `uk` › `fin1` "Finance"; `riv` "Riverside Authority" (external) › `fin2` "Finance"; `orph` with `parentId: 'missing'`; `arch` archived under `uk`.

```ts
it('builds paths root-first', () =>
  expect(pathOf('flood', idx)).toBe('Acme Group › Acme UK › Water › Flood Resilience'));
it('treats orphans as roots', () => expect(ancestorsOf('orph', idx)).toEqual([]));
it('collects descendants including self, excluding archived', () =>
  expect([...descendantIdsOf('uk', idx)].sort()).toEqual(['fin1', 'flood', 'uk', 'water']));
it('inherits relationship from the root', () => {
  expect(resolveRelationship('flood', idx)).toBe('internal');
  expect(resolveRelationship('fin2', idx)).toBe('external');
});
it('inherits fields from the nearest ancestor', () =>
  expect(resolveInherited('flood', 'sectorId', idx)).toEqual({
    value: 's1',
    inheritedFromId: 'grp',
  }));
it('refuses moving a unit under its descendant', () => {
  expect(wouldCreateCycle('uk', 'flood', idx)).toBe(true);
  expect(wouldCreateCycle('uk', 'uk', idx)).toBe(true);
  expect(wouldCreateCycle('flood', 'riv', idx)).toBe(false);
  expect(wouldCreateCycle('flood', undefined, idx)).toBe(false);
});
it('terminates on corrupt cycles', () => {
  const bad = buildOrgIndex([
    { ...unit('x'), parentId: 'y' },
    { ...unit('y'), parentId: 'x' },
  ]);
  expect(ancestorsOf('x', bad).length).toBeLessThanOrEqual(1);
});
it('finds the lowest common ancestor', () => {
  expect(lowestCommonAncestor(['flood', 'fin1'], idx)).toBe('uk');
  expect(lowestCommonAncestor(['flood'], idx)).toBe('flood');
  expect(lowestCommonAncestor(['flood', 'fin2'], idx)).toBeUndefined();
});
it('keeps ancestors of search matches', () =>
  expect([...filterTreeIds('flood', idx)].sort()).toEqual(['flood', 'grp', 'uk', 'water']));
it('disambiguates duplicate names by path', () => {
  const opts = buildOrgOptions(idx).filter((o) => o.label === 'Finance');
  expect(opts.map((o) => o.subLabel)).toEqual(['Acme Group › Acme UK', 'Riverside Authority']);
});
it('excludes a subtree for move targets', () =>
  expect(buildOrgOptions(idx, { excludeSubtreeOf: 'uk' }).map((o) => o.id)).not.toContain('water'));
it('hides archived units and their subtrees unless kept', () => {
  const withChild = buildOrgIndex([...fixture, { ...unit('archChild'), parentId: 'arch' }]);
  expect(buildOrgOptions(withChild).map((o) => o.id)).not.toEqual(
    expect.arrayContaining(['arch', 'archChild']),
  );
  expect(buildOrgOptions(withChild, { keepId: 'archChild' }).map((o) => o.id)).toContain(
    'archChild',
  );
});
it('flags duplicate siblings only', () => {
  expect(findDuplicateSibling('finance', 'uk', idx)?.id).toBe('fin1');
  expect(findDuplicateSibling('Finance', 'water', idx)).toBeUndefined();
});
it('handles a 7-level chain', () => {
  const chain = Array.from({ length: 7 }, (_, i) => ({
    ...unit(`n${i}`),
    parentId: i ? `n${i - 1}` : undefined,
  }));
  const ci = buildOrgIndex(chain);
  expect(ancestorsOf('n6', ci)).toHaveLength(6);
  expect(wouldCreateCycle('n0', 'n6', ci)).toBe(true);
});
```

- [ ] **Step 2:** `npm run test -- src/utils/orgTree.test.ts` → FAIL. **Step 3:** implement types + utils. **Step 4:** → PASS; `npm run lint:types` → exit 0 (additive types keep existing views compiling).
- [ ] **Step 5: Commit** — `feat: add CRM record types and organisation tree utilities`

### Task 9: Scoring model types and utilities

**Files:**

- Create: `src/types/scoring.ts`, `src/utils/scoring.ts`, `src/utils/scoring.test.ts`
- Modify: `src/types/config.ts` (`SettingsDocs` gains `scoringModel: ScoringModel`), `src/types/index.ts`

**Interfaces:**

- Produces (types): `RatingScale`, `ScoreSubject`, `ScoreDimension`, `ScoringModel` per spec §8, except `ScoringModel.map` is optional (`map?: {...}`). `ScoreSnapshot` stays in `src/types/crm.ts` (Task 8).
- Produces (utils): `dimensionsFor(model: ScoringModel | null, subject: ScoreSubject): ScoreDimension[]`; `activeFactors(dim: CompositeDimension)` (export `RatingDimension`/`CompositeDimension` narrowed aliases); `compositeTotal(dim: CompositeDimension, factorValues: Record<string, number>): number | undefined` (undefined if any active factor missing); `resolveTier(dim: CompositeDimension, total?: number)`; `normaliseToScale(value: number, from: { min: number; max: number }, to: { min: number; max: number }): number` (clamped); `buildScoreSnapshot(model: ScoringModel, subject: ScoreSubject, input: { values: Record<string, number>; factorValues: Record<string, number>; note?: string }, meta: { id: string; scoredAt: string; scoredBy: string }): ScoreSnapshot` (only dimensions for the subject; totals/tierIds only for complete composites); `isRescoreDue(latest: ScoreSnapshot | undefined, rescoreAfterDays: number, now: Date): boolean`; `mapValue(dim: ScoreDimension, snapshot: ScoreSnapshot | undefined, target: { min: number; max: number }): number | undefined`; `validateScoringModel(model: ScoringModel): string[]`.

- [ ] **Step 1: Write failing tests** — fixture `influence` composite (factors dp, reach, pipe, adv on 1–5; tiers t1 ≥16, t2 ≥11, t3 ≥4), rating `rel` 0–5, rating `acct` appliesTo organisation, archived rating `old`.

```ts
it.each([
  [16, 't1'],
  [15, 't2'],
  [11, 't2'],
  [10, 't3'],
  [4, 't3'],
])('tiers %i as %s', (total, tier) => expect(resolveTier(influence, total)?.id).toBe(tier));
it('returns no tier below the lowest band or when unscored', () => {
  expect(resolveTier(influence, 3)).toBeUndefined();
  expect(resolveTier(influence, undefined)).toBeUndefined();
});
it('needs every active factor', () =>
  expect(compositeTotal(influence, { dp: 5, reach: 5, pipe: 5 })).toBeUndefined());
it('ignores archived factors', () =>
  expect(compositeTotal(withArchivedAdv, { dp: 5, reach: 5, pipe: 5 })).toBe(15));
it('normalises 4–20 onto 0–5', () =>
  expect(normaliseToScale(16, { min: 4, max: 20 }, { min: 0, max: 5 })).toBe(3.75));
it('filters dimensions by subject and archive', () =>
  expect(dimensionsFor(model, 'organisation').map((d) => d.id)).toEqual(['acct']));
it('builds a snapshot with computed totals', () => {
  const s = buildScoreSnapshot(
    model,
    'stakeholder',
    { values: { rel: 3 }, factorValues: { dp: 4, reach: 4, pipe: 4, adv: 4 } },
    meta,
  );
  expect(s.totals).toEqual({ influence: 16 });
  expect(s.tierIds).toEqual({ influence: 't1' });
  expect(s.values).toEqual({ rel: 3 });
});
it('is due when never scored or stale', () => {
  const now = new Date('2026-11-27T12:00:00Z');
  expect(isRescoreDue(undefined, 30, now)).toBe(true);
  expect(isRescoreDue({ ...snap, scoredAt: '2026-10-27T11:00:00Z' }, 30, now)).toBe(true);
  expect(isRescoreDue({ ...snap, scoredAt: '2026-10-30T12:00:00Z' }, 30, now)).toBe(false);
});
it('reports invalid models', () => {
  expect(
    validateScoringModel({
      ...model,
      map: { xDimensionId: 'old', yDimensionId: 'nope', quadrantLabels: ['a', 'b', 'c', 'd'] },
    }),
  ).toEqual(
    expect.arrayContaining([
      'Map X axis must be an active people dimension.',
      'Map Y axis must be an active people dimension.',
    ]),
  );
  expect(validateScoringModel(withScale({ min: 5, max: 5 }))).toContain(
    '"Relationship level" scale minimum must be below its maximum.',
  );
  expect(validateScoringModel(withDuplicateTierMin)).toContain(
    '"Influence" tiers must have distinct minimum totals.',
  );
});
```

- [ ] **Step 2:** `npm run test -- src/utils/scoring.test.ts` → FAIL. **Step 3:** implement. **Step 4:** → PASS.
- [ ] **Step 5:** Extend `useSettingsStore` with `scoringModel: Ref<ScoringModel | null>` and `saveScoringModel(model): Promise<{ ok: boolean; error?: string }>` (refuses when `validateScoringModel` returns errors). `npm run lint:types` → exit 0.
- [ ] **Step 6: Commit** — `feat: add configurable scoring model types and scoring utilities`

### Task 10: CRM write planners

**Files:**

- Create: `src/utils/crmWrites.ts`, `src/utils/crmWrites.test.ts`

**Interfaces:**

- Consumes: Task 8 types.
- Produces: `CrmWriteSet = { engagements: Engagement[]; deleteEngagementIds: string[]; stakeholders: Stakeholder[]; stageHistory: StageHistoryEntry[] }`; `deriveStakeholderActivity(stakeholderId: string, engagements: Engagement[]): { lastTouchpointAt?: string; nextStepDueAt?: string }` (latest `date` among touchpoints listing the person; earliest `dueDate` of an incomplete `nextStep` on those touchpoints); `planTouchpointSave(input: { prev?: Engagement; next: Engagement; engagements: Engagement[]; stakeholders: Map<string, Stakeholder>; changedBy: string; now: string; newId: () => string }): CrmWriteSet`; `planTouchpointDelete(input: { prev: Engagement; engagements: Engagement[]; stakeholders: Map<string, Stakeholder> }): CrmWriteSet`; `planStakeholderSave(prev: Stakeholder | undefined, next: Stakeholder, now: string): Stakeholder` (appends `{ clientId: prev.clientId, jobTitle: prev.jobTitle, until: now }` when `clientId` or `jobTitle` changes; sets `updatedAt`); `planStageChange(stakeholder: Stakeholder, toStageId: string, meta: { changedBy: string; now: string; newId: () => string; touchpointId?: string }): { stakeholder: Stakeholder; entry: StageHistoryEntry } | null` (null when unchanged).

Rules: save/delete recompute activity for every stakeholder in `prev ∪ next` from the post-change engagement list; `next.stageChanges` entries not already present in `prev.stageChanges` (same `stakeholderId` + `toStageId`) are applied via `planStageChange` with `touchpointId = next.id`; only stakeholders whose derived fields or stage actually change are included.

- [ ] **Step 1: Write failing tests**

```ts
it('takes the latest touchpoint and earliest open next step', () =>
  expect(
    deriveStakeholderActivity('p1', [
      t('2026-11-01', ['p1'], step('2026-12-10')),
      t('2026-11-20', ['p1'], step('2026-12-01', true)),
      t('2026-11-25', ['p2']),
    ]),
  ).toEqual({ lastTouchpointAt: '2026-11-20', nextStepDueAt: '2026-12-10' }));
it('recomputes people removed from an edited touchpoint', () => {
  const set = planTouchpointSave({
    prev: tp(['p1', 'p2']),
    next: tp(['p1']),
    engagements,
    stakeholders,
    changedBy: 'st_1',
    now,
    newId,
  });
  expect(set.stakeholders.find((s) => s.id === 'p2')?.lastTouchpointAt).toBe('2026-10-01');
});
it('falls back after delete', () => {
  const set = planTouchpointDelete({ prev: latest, engagements, stakeholders });
  expect(set.deleteEngagementIds).toEqual([latest.id]);
  expect(set.stakeholders[0].lastTouchpointAt).toBe('2026-10-01');
});
it('applies a new stage change once', () => {
  const first = planTouchpointSave({
    next: withStage('p1', 'met'),
    engagements,
    stakeholders,
    changedBy: 'st_1',
    now,
    newId,
  });
  expect(first.stageHistory).toHaveLength(1);
  const again = planTouchpointSave({
    prev: withStage('p1', 'met'),
    next: { ...withStage('p1', 'met'), subject: 'x' },
    engagements,
    stakeholders,
    changedBy: 'st_1',
    now,
    newId,
  });
  expect(again.stageHistory).toHaveLength(0);
});
it('records role history only on unit or title change', () => {
  expect(planStakeholderSave(person, { ...person, clientId: 'water' }, now).roleHistory).toEqual([
    { clientId: 'uk', jobTitle: 'Head of Water', until: now },
  ]);
  expect(planStakeholderSave(person, { ...person, phone: '1' }, now).roleHistory).toEqual([]);
});
it('ignores a stage change to the current stage', () =>
  expect(planStageChange({ ...person, journeyStageId: 'met' }, 'met', meta)).toBeNull());
```

- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npm run test -- src/utils/crmWrites.test.ts` PASS.
- [ ] **Step 5: Commit** — `feat: add pure planners for CRM denormalised writes`

### Task 11: CRM persistence, service and store

**Files:**

- Modify: `src/services/types.ts`, `src/services/firebase.service.ts`
- Create: `src/services/crm.service.ts`, `src/stores/crm.store.ts`

**Interfaces:**

- Consumes: Tasks 8–10.
- Produces (`IDataProvider`): `getStakeholders(): Promise<Stakeholder[]>`; `saveStakeholder(s: Stakeholder): Promise<Stakeholder>`; `getOpportunities(): Promise<Opportunity[]>`; `saveOpportunity(o: Opportunity): Promise<Opportunity>`; `getScores(subject: ScoreSubject, subjectId: string): Promise<ScoreSnapshot[]>`; `addScore(subject: ScoreSubject, subjectId: string, snapshot: ScoreSnapshot): Promise<void>` (snapshot doc + parent `latestScore` in one batch; `'stakeholder'` → `stakeholders`, `'organisation'` → `clients`); `getAllStageHistory(): Promise<StageHistoryEntry[]>` (collection group `stageHistory`); `commitCrmWriteSet(set: CrmWriteSet): Promise<void>` (one chunked batch: set engagements, delete ids, set stakeholders, set `stakeholders/{stakeholderId}/stageHistory/{id}`).
- `SeedDataset` gains `STAKEHOLDERS?`, `OPPORTUNITIES?`, `STAGE_HISTORY?: StageHistoryEntry[]`, `SCORES?: { subject: ScoreSubject; subjectId: string; snapshot: ScoreSnapshot }[]`; `wipeDatabase` root list + `'stakeholders', 'opportunities'`, deep list + `'scores', 'stageHistory'`.
- Produces (`crm.service.ts`): `CrmContext = { engagements: Engagement[]; stakeholders: Map<string, Stakeholder>; currentStaffId: string; now: () => Date; newId: (prefix: string) => string }`; `saveTouchpoint(next: Engagement, ctx: CrmContext): Promise<CrmWriteSet>`; `deleteTouchpoint(id: string, ctx: CrmContext): Promise<CrmWriteSet>`; `saveStakeholderRecord(next: Stakeholder, ctx: CrmContext): Promise<Stakeholder>`; `changeStage(stakeholderId: string, toStageId: string, ctx: CrmContext): Promise<CrmWriteSet>`; `rescore(subject: ScoreSubject, subjectId: string, snapshot: ScoreSnapshot): Promise<void>`. Each plans via Task 10 then persists via `dataService`.
- Produces (`useCrmStore`): state `clients`, `stakeholders`, `opportunities`, `engagements`, `stageHistory`, `projects`, `quotes` (all `Ref<T[]>`), `isLoaded`, `isLoading`; computed `orgIndex: ComputedRef<OrgIndex>`, `stakeholderLookup`, `opportunityLookup`, `engagementLookup` (Maps); `ensureLoaded(): Promise<void>`; `refresh(): Promise<void>`; actions (all `Promise<{ ok: boolean; error?: string; id?: string }>`, toast on failure, apply results to local state): `saveClient(client: Client)`, `saveStakeholder(next: Stakeholder)`, `saveTouchpoint(next: Engagement)`, `deleteTouchpoint(id: string)`, `changeStage(stakeholderId: string, toStageId: string)`, `completeNextStep(target: { kind: 'touchpoint' | 'opportunity'; id: string })`, `saveOpportunity(next: Opportunity)`, `rescore(subject: ScoreSubject, subjectId: string, snapshot: ScoreSnapshot)`. `currentStaffId` comes from `useAuthStore().currentUser?.id`; ids from `createEntityId` with prefixes `pp` (person), `opp`, `eng`, `stg`, `scr`, `cl`.

- [ ] **Step 1:** Data-provider methods + seed/wipe.
- [ ] **Step 2:** `crm.service.ts`.
- [ ] **Step 3:** `crm.store.ts` (`ensureLoaded` loads everything with one `Promise.all`, plus `configLists`/`settings` stores' `ensureLoaded`).
- [ ] **Step 4: Verify** — `npm run lint:types` → exit 0.
- [ ] **Step 5: Commit** — `feat: add CRM persistence, write orchestration and store`

### Task 12: Seed data rewrite

**Files:**

- Modify: `src/data/initialData.ts`, `src/components/admin/DevOverlay.vue` (`templateData` adds `CONFIG_LISTS`, `SETTINGS`, `STAKEHOLDERS`, `OPPORTUNITIES`, `STAGE_HISTORY`, `SCORES`)
- Test: `src/data/initialData.test.ts`

Seed content (fictional, generic names only; replace "Elon M." and any real-sounding people):

- `CONFIG_LISTS`: unit types (Group, Company, Division, Department, Team); 4 markets; archetypes "Strategic sponsor & connector", "Market connector", "Internal navigator", "Sector & opportunity leader", "C-suite"; leadership levels; touchpoint types Introduction (`countsAsIntroduction`), Meeting (`countsAsMeeting`), Workshop (`countsAsMeeting`), Call, Email, Follow-up; journey stages Identified, Contacted, Met, Engaged, Advocate; opportunity stages Target, Emerging, Active, Pursued (open), Won (won), Lost (lost); playbook sections Background, Meeting goal, Opening approach, Strategic opportunities, Questions to raise, Relevant example, Desired outcome; tag groups Markers (multi; stakeholder, opportunity), Risk (single; organisation, stakeholder), Stance (single; stakeholder); tags Key relationship (star, purple, featured), Key external opportunity (star, emerald, featured), Do not pursue (ban, red, featured, danger), No-go (ban, red, featured, danger), Restricted (lock, amber, featured, warning "Approval needed before engaging"), Enhanced review (shield-alert, amber, warning), Watch list (eye, blue, info), Strategic risk (alert-triangle, red, warning), Champion (thumbs-up, green), Detractor (thumbs-down, red).
- `SETTINGS.crm` = `DEFAULT_CRM_SETTINGS`; `SETTINGS.scoringModel` = spec §8 default seed.
- `CLIENTS`: one internal group ≥ 4 levels deep with a duplicate-named department in two branches; ≥ 3 external organisations, one with 2+ levels; existing client ids kept where projects reference them; `tagIds` incl. one Restricted unit.
- `STAKEHOLDERS`: converted from today's seed contacts plus internal people (≥ 12 total, mixed stages/cadences/owners, ≥ 2 main contacts, some unscored); `OPPORTUNITIES` (≥ 6 across stages, one single-threaded, one influenced, one linked to a project); `ENGAGEMENTS` in the new shape (with next steps incl. one overdue); `PROJECTS` re-pointed so at least one hangs off a department; `STAGE_HISTORY` and `SCORES` consistent with the above.

- [ ] **Step 1: Write failing integrity test**

```ts
const ids = (list: { id: string }[]) => new Set(list.map((i) => i.id));
it('resolves every organisation parent and has no cycles', () => {
  const idx = buildOrgIndex(CLIENTS);
  for (const c of CLIENTS) {
    if (c.parentId) expect(idx.byId.has(c.parentId)).toBe(true);
    expect(wouldCreateCycle(c.id, c.parentId, idx)).toBe(false);
  }
});
it('links people, touchpoints, opportunities and projects to real records', () => {
  const units = ids(CLIENTS),
    people = ids(STAKEHOLDERS),
    opps = ids(OPPORTUNITIES);
  for (const s of STAKEHOLDERS) expect(units.has(s.clientId)).toBe(true);
  for (const e of ENGAGEMENTS) {
    e.stakeholderIds?.forEach((id) => expect(people.has(id)).toBe(true));
    e.opportunityIds?.forEach((id) => expect(opps.has(id)).toBe(true));
    expect(ids(CONFIG_LISTS.touchpointTypes!).has(e.typeId!)).toBe(true);
  }
  for (const p of PROJECTS) expect(units.has(p.clientId)).toBe(true);
});
it('only references existing config items', () => {
  const tagIds = ids(CONFIG_LISTS.tags!),
    stageIds = ids(CONFIG_LISTS.journeyStages!);
  [...CLIENTS, ...STAKEHOLDERS, ...OPPORTUNITIES].forEach((r) =>
    (r.tagIds ?? []).forEach((t) => expect(tagIds.has(t)).toBe(true)),
  );
  STAKEHOLDERS.forEach(
    (s) => s.journeyStageId && expect(stageIds.has(s.journeyStageId)).toBe(true),
  );
});
it('ships a valid scoring model', () =>
  expect(validateScoringModel(SETTINGS.scoringModel!)).toEqual([]));
```

- [ ] **Step 2:** `npm run test -- src/data/initialData.test.ts` → FAIL. **Step 3:** rewrite seed. **Step 4:** → PASS; `npm run lint:types` → exit 0 (legacy views still compile on additive types).
- [ ] **Step 5:** Manual: dev overlay → reset database → Admin › Lists shows seeded lists.
- [ ] **Step 6: Commit** — `feat: rewrite seed data for organisation tree, people and CRM config`

## Phase 3 — Scoring UI

### Task 13: Score scale, rescoring and Admin Scoring tab

**Files:**

- Create: `src/components/crm/scoring/ScoreScale.vue`, `ScoresPanel.vue`, `RescoreModal.vue`; `src/components/admin/config/AdminScoringTab.vue`; `src/composables/useScoringModelEditor.ts`
- Modify: `src/composables/useAdminData.ts` (`AdminTabId` + `'scoring'`), `src/views/AdminView.vue`, `src/assets/main.css` (`.score-dot` classes)

**Interfaces:**

- Consumes: Task 9 utils, `useSettingsStore.saveScoringModel`, `useCrmStore.rescore`.
- Produces: `ScoreScale` props `{ scale: RatingScale; modelValue?: number; color: UiColor; label: string; readonly?: boolean }` emits `update:modelValue` — a radiogroup of numbered dots joined by a line with the label under each (style of the scoring key image), arrow-key navigable; `ScoresPanel` props `{ subject: ScoreSubject; subjectId: string; latest?: ScoreSnapshot }` (rating dims as read-only `ScoreScale`, composite total + tier badge, last scored via `formatRelativeDays`, "Needs rescoring" badge via `isRescoreDue`, **Rescore** button, collapsible history loaded via `dataService.getScores`); `RescoreModal` props `{ subject: ScoreSubject; subjectId: string; latest?: ScoreSnapshot; isOpen: boolean }` emits `close`, `saved` (prefills from latest; composite factors shown with low/high labels; saves `buildScoreSnapshot`); `useScoringModelEditor()` → `{ draft: Ref<ScoringModel>; errors: ComputedRef<string[]>; addDimension(kind: 'rating' | 'composite'): void; removeOrArchive(id: string): void; save(): Promise<{ ok: boolean; error?: string }> }` (dimensions already referenced by any snapshot can only be archived — check via `latestScore` across `crmStore`).

- [ ] **Step 1:** Components + composable + tab wiring. Empty-model state: panel shows "No scoring set up — configure it in Admin › Scoring".
- [ ] **Step 2: Verify** — `npm run lint` → exit 0. Manual: Admin › Scoring edits a tier threshold, save; invalid map axis shows the validation message and blocks save.
- [ ] **Step 3: Commit** — `feat: add score scale, rescoring flow and admin scoring editor`

## Phase 4 — Navigation & organisations

### Task 14: URL filters, CRM layout and routes

**Files:**

- Create: `src/utils/filters.ts`, `src/utils/filters.test.ts`, `src/composables/useUrlFilters.ts`, `src/views/crm/CrmLayoutView.vue`, `src/constants/crmNav.ts`
- Modify: `src/router/index.ts`, `src/components/shared/layout/AppSidebar.vue` (remove Engagements item; CRM active for `navKey: 'crm'`)

**Interfaces:**

- Produces: `FilterFieldType = 'string' | 'string[]' | 'boolean'`; `FilterSchema<T> = { [K in keyof T]-?: FilterFieldType }`; `parseFilters<T>(query: LocationQuery, schema: FilterSchema<T>, defaults?: Partial<T>): Partial<T>` (arrays split on `,`, booleans `'1'`/`'0'`, repeated keys take first, unknown keys ignored); `serializeFilters<T>(filters: Partial<T>, schema: FilterSchema<T>, defaults?: Partial<T>): Record<string, string>` (omits empty strings/arrays and values equal to defaults); `countActiveFilters<T>(filters, schema, defaults?): number`; `useUrlFilters<T>(schema: FilterSchema<T>, defaults?: Partial<T>)` → `{ filters: ComputedRef<Partial<T>>; setFilter<K extends keyof T>(key: K, value: T[K] | undefined): void; clearAll(): void; activeCount: ComputedRef<number> }` (writes with `router.replace`, preserves other query keys); `CRM_NAV: { routeName: string; label: string; icon: IconKey }[]`.

Routes (spec §9.1): `/crm` → `CrmLayoutView` with children; at this task children are `organisations` (temporarily the existing `CrmView`), `organisations/:clientId` (name `client-detail`, temporarily `ClientDetailView`), `touchpoints` (temporarily `EngagementsView`); `''` redirects to `organisations` (Task 18 switches it to `people`). Legacy: `/crm/:clientId(cl[^/]*)` → `{ name: 'client-detail' }`, `/engagements` → `/crm/touchpoints`. Children carry `meta: { permission: 'crm', navKey: 'crm' }` (touchpoints `permission: 'engagements'`). `CrmLayoutView`: page header, tab bar from `CRM_NAV` filtered to routes the user can access, slot for global search (Task 15), `<RouterView>`.

- [ ] **Step 1: Write failing tests**

```ts
type F = { q: string; tagIds: string[]; subUnits: boolean };
const schema: FilterSchema<F> = { q: 'string', tagIds: 'string[]', subUnits: 'boolean' };
it('round-trips', () => {
  const f = { q: 'flood', tagIds: ['a', 'b'], subUnits: false };
  expect(
    parseFilters(serializeFilters(f, schema, { subUnits: true }), schema, { subUnits: true }),
  ).toEqual(f);
});
it('omits empty values and defaults', () =>
  expect(
    serializeFilters({ q: '', tagIds: [], subUnits: true }, schema, { subUnits: true }),
  ).toEqual({}));
it('applies defaults when absent', () =>
  expect(parseFilters({}, schema, { subUnits: true })).toEqual({ subUnits: true }));
it('takes the first of repeated keys', () =>
  expect(parseFilters({ q: ['a', 'b'] }, schema).q).toBe('a'));
it('counts only non-default filters', () =>
  expect(countActiveFilters({ q: 'x', subUnits: true }, schema, { subUnits: true })).toBe(1));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement utils, composable, layout, routes, sidebar → **Step 4:** `npm run test -- src/utils/filters.test.ts` PASS; `npm run lint:types` exit 0; manual: `/engagements` and `/crm/cl_tech` redirect; CRM tabs render.
- [ ] **Step 5: Commit** — `feat: add CRM layout, sub-navigation and URL-synced filters`

### Task 15: Organisation picker, global search, project reassignment

**Files:**

- Create: `src/components/crm/OrgUnitPicker.vue`, `src/utils/crmSearch.ts`, `src/utils/crmSearch.test.ts`, `src/components/crm/CrmGlobalSearch.vue`, `src/components/projects/ProjectCreateModal.vue`
- Modify: `src/views/crm/CrmLayoutView.vue`, `src/views/ProjectsView.vue` (use `ProjectCreateModal`; client column shows path), `src/components/projects/ProjectModals.vue` (edit form gains organisation picker), `src/composables/useProjectDetail.ts` (`EditProjectPayload` gains `clientId`; persisted on save), `src/composables/useProjects.ts`

**Interfaces:**

- Consumes: `buildOrgOptions`, `pathOf` (Task 8), `useCrmStore` (Task 11).
- Produces: `OrgUnitPicker` props `{ modelValue?: string; label: string; relationship?: OrganisationRelationship; excludeSubtreeOf?: string; includeArchived?: boolean; required?: boolean; placeholder?: string; id?: string }` emits `update:modelValue: [value: string | undefined]` (wraps `AppSearchableSelect` with `multi=false`; `keepId = modelValue`); `CrmSearchResult = { kind: 'person' | 'organisation' | 'opportunity'; id: string; label: string; subLabel?: string; score: number }`; `normaliseSearchText(text: string): string` (NFD strip diacritics, lowercase, trim, collapse whitespace); `searchCrm(query: string, sources: { stakeholders: Stakeholder[]; index: OrgIndex; opportunities: Opportunity[] }, limit = 8): CrmSearchResult[]` (archived excluded; score exact 3 > prefix 2 > word-prefix 1.5 > substring 1 > path-only 0.5; ties by label); `ProjectCreateModal` props `{ isOpen: boolean; presetClientId?: string }` emits `close`, `created: [projectId: string]` (form + validation moved out of `ProjectsView` unchanged apart from the picker).

`CrmGlobalSearch`: input in the CRM header; `/` focuses it unless focus is in an editable element; arrow keys + Enter navigate to `people/:id`, `organisations/:id`, `opportunities/:id` (opportunity/person routes exist from later tasks — until then those result kinds are omitted by passing empty sources).

- [ ] **Step 1: Write failing tests**

```ts
it('normalises diacritics and whitespace', () =>
  expect(normaliseSearchText('  Zoë   Ångström ')).toBe('zoe angstrom'));
it('ranks exact over prefix over substring', () =>
  expect(searchCrm('water', src).map((r) => r.label)).toEqual([
    'Water',
    'Waterways Board',
    'Clearwater Ltd',
  ]));
it('matches organisations by path', () =>
  expect(searchCrm('acme uk flood', src).find((r) => r.id === 'flood')?.subLabel).toBe(
    'Acme Group › Acme UK › Water',
  ));
it('returns both duplicate-named units with distinct paths', () =>
  expect(searchCrm('finance', src).map((r) => r.subLabel)).toEqual([
    'Acme Group › Acme UK',
    'Riverside Authority',
  ]));
it('excludes archived and respects limit', () => expect(searchCrm('a', src, 2)).toHaveLength(2));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npm run test -- src/utils/crmSearch.test.ts` PASS; `npm run lint:types` exit 0; manual: create a project on a deep department; edit it and reassign to another unit; reload → persisted.
- [ ] **Step 5: Commit** — `feat: add path-aware organisation picker, CRM search and project reassignment`

### Task 16: Period ranges, roll-ups, opportunity rules, Organisations tree

**Files:**

- Modify: `src/utils/date.ts` (+ `periodRange`), Create: `src/utils/date.test.ts`
- Create: `src/utils/opportunities.ts`, `src/utils/opportunities.test.ts`, `src/utils/orgRollups.ts`, `src/utils/orgRollups.test.ts`
- Create: `src/views/crm/OrganisationsView.vue`, `src/composables/useOrganisationTree.ts`, `src/components/crm/organisations/OrgTreeNode.vue`, `src/components/crm/organisations/OrgUnitFormModal.vue`
- Modify: `src/router/index.ts` (`organisations` → `OrganisationsView`); delete `src/views/CrmView.vue`, `src/composables/useCrm.ts`

**Interfaces:**

- Produces: `CrmPeriod = 'week' | 'month' | 'quarter' | 'year'`; `periodRange(period: CrmPeriod, now: Date): { start: Date; end: Date }` (calendar period containing `now`; week starts Monday; `end` at 23:59:59.999).
- Produces (`opportunities.ts`): `isInfluenced(opp: Opportunity, engagements: Engagement[]): boolean`; `isSingleThreaded(opp: Opportunity, stages: Map<string, ConfigItem>, stakeholders: Map<string, Stakeholder>): boolean` (open category and ≤ 1 non-archived linked person); `stageCategory(stageId: string, stages: Map<string, ConfigItem>): 'open' | 'won' | 'lost'` (unknown ⇒ `'open'`); `opportunityRevenue(opp: Opportunity, quotes: Quote[]): number`.
- Produces (`orgRollups.ts`): `RollupData = { index: OrgIndex; stakeholders: Stakeholder[]; opportunities: Opportunity[]; engagements: Engagement[]; projects: Project[]; quotes: Quote[]; opportunityStages: Map<string, ConfigItem>; tierDimensionId?: string }`; `OrgRollup = { unitIds: Set<string>; revenue: number; openOpportunityCount: number; pipelineValue: number; influencedCount: number; peopleCount: number; mainContactIds: string[]; peopleByStage: Record<string, number>; peopleByTier: Record<string, number>; coverage: { covered: number; total: number } | null; touchpointsInPeriod: number; lastTouchedAt?: string; overdueNextSteps: number; ownerIds: string[] }`; `computeOrgRollup(unitId: string, data: RollupData, opts: { includeDescendants: boolean; period?: { start: Date; end: Date }; now: Date }): OrgRollup` (`peopleByTier` keyed by tier id or `'unscored'`; `peopleByStage` keyed by stage id or `'none'`; coverage = sub-units (excluding self, non-archived) whose subtree has ≥ 1 active person ÷ sub-units, `null` when none; overdue counts touchpoint and opportunity next steps); `countsByUnit(data: RollupData): Map<string, { people: number; openOpportunities: number; lastTouchedAt?: string }>` (single pass, subtree-inclusive).
- Produces: `useOrganisationTree()` → `{ query: Ref<string>; visibleIds: ComputedRef<Set<string>>; expanded: Ref<Set<string>>; toggle(id: string): void; roots: ComputedRef<{ internal: Client[]; external: Client[] }>; counts: ComputedRef<Map<...>> }`; `OrgUnitFormModal` props `{ isOpen: boolean; unit?: Client; parentId?: string }` emits `close`, `saved: [id: string]` (name, unit type, relationship — top-level only, parent via `OrgUnitPicker` with `excludeSubtreeOf`, sector/market/region with inherited placeholder text, owners, tags; refuses `findDuplicateSibling` and `wouldCreateCycle`).

- [ ] **Step 1: Write failing tests**

```ts
// date.test.ts — now = Thu 2026-11-27 15:00 local
it('week is Monday–Sunday inclusive', () =>
  expect(fmt(periodRange('week', now))).toEqual(['2026-11-23', '2026-11-29T23:59:59.999']));
it('quarter covers Oct–Dec', () =>
  expect(fmt(periodRange('quarter', now))).toEqual(['2026-10-01', '2026-12-31T23:59:59.999']));
// opportunities.test.ts
it('is influenced by a touchpoint on or before involvement', () => {
  expect(isInfluenced({ ...opp, involvedAt: '2026-06-01' }, [tp('2026-06-01', ['p1'])])).toBe(true);
  expect(isInfluenced({ ...opp, involvedAt: '2026-06-01' }, [tp('2026-06-02', ['p1'])])).toBe(
    false,
  );
  expect(isInfluenced({ ...opp, involvedAt: undefined }, [tp('2026-01-01', ['p1'])])).toBe(false);
});
it('flags single-threaded open opportunities only', () => {
  expect(isSingleThreaded({ ...opp, stakeholderIds: ['p1'] }, stages, people)).toBe(true);
  expect(isSingleThreaded({ ...opp, stageId: 'won', stakeholderIds: [] }, stages, people)).toBe(
    false,
  );
  expect(
    isSingleThreaded({ ...opp, stakeholderIds: ['p1', 'archivedPerson'] }, stages, people),
  ).toBe(true);
});
// orgRollups.test.ts (fixture tree from Task 8)
it('rolls up revenue from projects anywhere in the subtree', () =>
  expect(computeOrgRollup('uk', data, all).revenue).toBe(15000));
it('scopes to this unit only on request', () =>
  expect(computeOrgRollup('uk', data, { ...all, includeDescendants: false }).peopleCount).toBe(1));
it('reports coverage of sub-units', () =>
  expect(computeOrgRollup('uk', data, all).coverage).toEqual({ covered: 2, total: 3 }));
it('returns null coverage for leaves', () =>
  expect(computeOrgRollup('flood', data, all).coverage).toBeNull());
it('buckets unscored people', () =>
  expect(computeOrgRollup('grp', data, all).peopleByTier.unscored).toBe(2));
it('counts open pipeline and influenced', () =>
  expect(
    pick(computeOrgRollup('grp', data, all), [
      'openOpportunityCount',
      'pipelineValue',
      'influencedCount',
    ]),
  ).toEqual({ openOpportunityCount: 2, pipelineValue: 80000, influencedCount: 1 }));
it('lists main contacts across the subtree', () =>
  expect(computeOrgRollup('grp', data, all).mainContactIds).toEqual(['p1', 'p3']));
it('counts by unit in one pass matching rollups', () =>
  expect(countsByUnit(data).get('uk')?.people).toBe(computeOrgRollup('uk', data, all).peopleCount));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement utils → **Step 4:** `npm run test -- src/utils/date.test.ts src/utils/opportunities.test.ts src/utils/orgRollups.test.ts` PASS.
- [ ] **Step 5:** Organisations view: Internal and External sections; search box expands to matches (`filterTreeIds`); each node shows unit type icon, name, people count, open opportunities, last touched (`formatRelativeDays`); actions add top-level, add sub-unit, edit/move, archive/restore (confirm via `AppConfirmModal`); "show archived" toggle. Delete `CrmView.vue`, `useCrm.ts`.
- [ ] **Step 6: Verify** — `npm run lint:types` exit 0; manual: move "Water" under "Acme Europe" → subtree moves; try moving "Acme UK" under "Water" → blocked with message.
- [ ] **Step 7: Commit** — `feat: add organisation tree view with roll-up and opportunity rules`

### Task 17: Organisation page

**Files:**

- Create: `src/views/crm/OrganisationDetailView.vue`, `src/composables/useOrganisationDetail.ts`, `src/components/crm/CrmBreadcrumbs.vue`, `src/components/crm/organisations/OrgRollupCards.vue`, `MainContactsStrip.vue`, `OrgAccountMap.vue`, `src/components/crm/ResourceLinksEditor.vue`, `src/components/crm/CrmPeriodToggle.vue`
- Modify: `src/router/index.ts` (`organisations/:clientId` → new view, name `client-detail`)
- Delete: `src/views/ClientDetailView.vue`, `src/composables/useClientDetail.ts`, `src/components/crm/ClientModals.vue`, `src/components/crm/ClientDistributionChart.vue`

**Interfaces:**

- Consumes: Tasks 7, 13, 15, 16.
- Produces: `useOrganisationDetail(clientId: Ref<string>)` → `{ unit: ComputedRef<Client | undefined>; ancestors; children; includeDescendants: Ref<boolean>; period: Ref<CrmPeriod>; rollup: ComputedRef<OrgRollup | null>; alertTagIds: ComputedRef<string[]> (own + ancestors); projects: ComputedRef<Project[]> (respecting includeDescendants); saveLinks(links: ResourceLink[]): Promise<void> }`; `CrmBreadcrumbs` props `{ clientId?: string; current?: string }` (each crumb links to `client-detail`; root crumb links to Organisations tab); `CrmPeriodToggle` props `{ modelValue: CrmPeriod }` emits update; `OrgAccountMap` props `{ unitId: string }` (one column per direct child unit + "Directly in {unit}" column; person cards coloured by tier with stage, owner, `RecencyIndicator` stub = last touched text until Task 18; clicking a column header navigates to that unit); `ResourceLinksEditor` props `{ modelValue: ResourceLink[]; editable: boolean }` emits update (validates `http(s)://` URLs).

Page layout per spec §9.4: header (breadcrumbs, name, unit type, inherited sector/market/region shown as "inherited from …", owners, `AppTagIcons`, tags, `AppTagAlerts`, `ScoresPanel` subject `organisation` when `dimensionsFor(model,'organisation')` non-empty); roll-up cards with period toggle and "include sub-units" toggle; main contacts strip; account map; tabs **Sub-units** (child list with counts) · **Projects** (status, approved revenue via `formatCurrency`) · **Links**. Actions: New sub-unit (`OrgUnitFormModal` with parentId), **New Project** (`ProjectCreateModal` with `presetClientId`), Edit/Move, Archive. People, Opportunities and Touchpoints tabs are added by Tasks 18, 22, 21.

- [ ] **Step 1:** Implement composable, components, view; delete old files; fix any imports.
- [ ] **Step 2: Verify** — `npm run lint` exit 0; `npm run build` exit 0; manual: open a top-level organisation, toggle sub-units → numbers change; New Project from a department appears under Projects with that department.
- [ ] **Step 3: Commit** — `feat: add organisation page with roll-ups, main contacts and account map`

## Phase 5 — People

### Task 18: Cadence rules, People list, person form

**Files:**

- Create: `src/utils/cadence.ts`, `src/utils/cadence.test.ts`, `src/utils/stakeholderFilters.ts`, `src/utils/stakeholderFilters.test.ts`, `src/views/crm/StakeholdersView.vue`, `src/composables/useStakeholderList.ts`, `src/components/crm/people/StakeholderTable.vue`, `StakeholderFilterBar.vue`, `StakeholderFormModal.vue`, `RecencyIndicator.vue`
- Modify: `src/router/index.ts` (`people` route; `''` redirect → `people`), `src/constants/crmNav.ts`, `src/views/crm/OrganisationDetailView.vue` (People tab), `src/components/crm/organisations/OrgAccountMap.vue` (use `RecencyIndicator`)

**Interfaces:**

- Produces (`cadence.ts`): `CADENCE_DAYS: Record<ContactCadence, number>` = `{ weekly: 7, monthly: 30, bimonthly: 61, quarterly: 91, half_yearly: 182, yearly: 365 }`; `CADENCE_LABELS: Record<ContactCadence, string>`; `contactWindowDays(s: Stakeholder, settings: CrmSettings): number`; `isInactive(s: Stakeholder, settings: CrmSettings, now: Date): boolean`; `recencyRatio(s: Stakeholder, settings: CrmSettings, now: Date): number` (1 touched today → 0 at/after window or never, linear); `isOverdue(dueDate: string | undefined, now: Date): boolean` (true only when due date is before today's local date).
- Produces (`stakeholderFilters.ts`): `StakeholderFilters = { q: string; scope: string; subUnits: boolean; relationship: string; mainOnly: boolean; ownerIds: string[]; sectorIds: string[]; marketIds: string[]; regionIds: string[]; archetypeIds: string[]; leadershipLevelIds: string[]; stageIds: string[]; tierIds: string[]; tagIds: string[]; overdue: boolean; inactive: boolean; rescore: boolean; archived: boolean }`; `STAKEHOLDER_FILTER_SCHEMA: FilterSchema<StakeholderFilters>`; `STAKEHOLDER_FILTER_DEFAULTS = { subUnits: true }`; `filterStakeholders(list: Stakeholder[], f: Partial<StakeholderFilters>, ctx: { index: OrgIndex; settings: CrmSettings; now: Date; tierDimensionId?: string }): Stakeholder[]` (array filters OR within a field, AND across fields; `tierIds` may include `'unscored'`; `q` uses `normaliseSearchText` on name, job title, email and unit path; archived excluded unless `archived`).
- Produces: `StakeholderTable` props `{ stakeholders: Stakeholder[]; showUnit?: boolean; emptyText?: string }`; `StakeholderFilterBar` props `{ filters: Partial<StakeholderFilters>; hideScope?: boolean }` emits `update: [key, value]`, `clear`; `StakeholderFormModal` props `{ isOpen: boolean; stakeholder?: Stakeholder; presetClientId?: string }` emits `close`, `saved: [id: string]` (all §7.2 editable fields; unit required via `OrgUnitPicker`; tags via `AppTagPicker entity="stakeholder"`); `RecencyIndicator` props `{ stakeholder: Stakeholder }` (dot whose opacity = `recencyRatio`, text `formatRelativeDays`, accessible label).

- [ ] **Step 1: Write failing tests**

```ts
const now = new Date(2026, 10, 27, 10, 0);
it('is not overdue on the due date', () => expect(isOverdue('2026-11-27', now)).toBe(false));
it('is overdue the day after', () => expect(isOverdue('2026-11-26', now)).toBe(true));
it('treats never-touched as inactive and fully faded', () => {
  expect(isInactive(person({}), settings, now)).toBe(true);
  expect(recencyRatio(person({}), settings, now)).toBe(0);
});
it('uses cadence over the default window', () => {
  expect(
    isInactive(person({ cadence: 'weekly', lastTouchpointAt: '2026-11-19' }), settings, now),
  ).toBe(true);
  expect(isInactive(person({ lastTouchpointAt: '2026-10-01' }), settings, now)).toBe(false);
});
it('fades linearly', () =>
  expect(
    recencyRatio(person({ cadence: 'monthly', lastTouchpointAt: '2026-11-12' }), settings, now),
  ).toBeCloseTo(0.5, 1));
// stakeholderFilters.test.ts
it('scopes to a unit including sub-units by default', () =>
  expect(ids(filterStakeholders(list, { scope: 'uk', subUnits: true }, ctx))).toEqual([
    'p1',
    'p2',
  ]));
it('scopes to the unit only', () =>
  expect(ids(filterStakeholders(list, { scope: 'uk', subUnits: false }, ctx))).toEqual(['p1']));
it('derives internal/external from the tree', () =>
  expect(ids(filterStakeholders(list, { relationship: 'external' }, ctx))).toEqual(['p4']));
it('ORs within a field and ANDs across', () =>
  expect(
    ids(filterStakeholders(list, { stageIds: ['met', 'engaged'], mainOnly: true }, ctx)),
  ).toEqual(['p1']));
it('filters unscored', () =>
  expect(ids(filterStakeholders(list, { tierIds: ['unscored'] }, ctx))).toEqual(['p3', 'p4']));
it('searches unit path and ignores accents', () =>
  expect(ids(filterStakeholders(list, { q: 'flood resilience' }, ctx))).toEqual(['p2']));
it('hides archived unless asked', () =>
  expect(ids(filterStakeholders(list, {}, ctx))).not.toContain('p5'));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement utils → **Step 4:** `npm run test -- src/utils/cadence.test.ts src/utils/stakeholderFilters.test.ts` PASS.
- [ ] **Step 5:** Views/components; table on desktop, stacked cards below `md`; filter chips with clear-all; New person button. Org page People tab = `StakeholderTable` over `filterStakeholders(..., { scope: id, subUnits: includeDescendants })` + "Add person" (`presetClientId`).
- [ ] **Step 6: Verify** — `npm run lint:types` exit 0; manual: filter by an organisation, copy URL to a new tab → same results.
- [ ] **Step 7: Commit** — `feat: add people list with cadence-aware filters and person form`

### Task 19: Person profile

**Files:**

- Create: `src/views/crm/StakeholderDetailView.vue`, `src/composables/useStakeholderDetail.ts`, `src/utils/connections.ts`, `src/utils/connections.test.ts`, `src/components/crm/people/PlaybookEditor.vue`, `ConnectionsEditor.vue`, `RoleHistoryList.vue`
- Modify: `src/router/index.ts` (`people/:stakeholderId`), `src/components/crm/CrmGlobalSearch.vue` (enable person results)

**Interfaces:**

- Produces: `ConnectionView = { stakeholderId: string; type: StakeholderConnectionType; direction: 'outgoing' | 'incoming'; label: string; note?: string }`; `connectionsFor(id: string, stakeholders: Stakeholder[]): ConnectionView[]` (labels: outgoing `reports_to` "Reports to", `influences` "Influences", `introduced_by` "Introduced by", `works_with` "Works with"; incoming `reports_to` "Manages", `influences` "Influenced by", `introduced_by` "Introduced", `works_with` "Works with"; a mutual `works_with` appears once; references to missing people skipped); `useStakeholderDetail(id: Ref<string>)` → `{ stakeholder; unitPath; alertTagIds (own + unit ancestors); connections; savePlaybook(p: Record<string, string>); saveConnections(c: Stakeholder['connections']); saveLinks(l: ResourceLink[]); setStage(stageId: string); toggleMainContact(): Promise<void> }`; `PlaybookEditor` props `{ modelValue: Record<string, string>; editable: boolean }` (one textarea per active `playbookSections` item with its description as help text; keeps text for archived sections, shown read-only); `ConnectionsEditor` props `{ stakeholderId: string; editable: boolean }`.

Page per spec §9.5: breadcrumbs, header (name, job title, main-contact badge, owner, `AppTagIcons`, tag chips, `AppTagAlerts`), journey stage select (writes via `crmStore.changeStage`), `ScoresPanel subject="stakeholder"`, tabs **Playbook · Connections · Links · Role history** (Timeline added by Task 21, Opportunities by Task 22), Edit (`StakeholderFormModal`), Log touchpoint button (wired in Task 20).

- [ ] **Step 1: Write failing tests**

```ts
it('shows inverse labels for incoming links', () =>
  expect(connectionsFor('boss', people)).toContainEqual({
    stakeholderId: 'p1',
    type: 'reports_to',
    direction: 'incoming',
    label: 'Manages',
  }));
it('collapses mutual works_with', () =>
  expect(connectionsFor('p1', people).filter((c) => c.type === 'works_with')).toHaveLength(1));
it('skips missing people', () =>
  expect(connectionsFor('p1', people).map((c) => c.stakeholderId)).not.toContain('ghost'));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npm run test -- src/utils/connections.test.ts` PASS; `npm run lint:types` exit 0; manual: change stage on profile → appears in stage history (Firestore) and People list stage column.
- [ ] **Step 5: Commit** — `feat: add person profile with playbook, connections and scoring`

### Task 20: Quick-log touchpoint

**Files:**

- Create: `src/utils/touchpointForm.ts`, `src/utils/touchpointForm.test.ts`, `src/stores/touchpointLog.store.ts`, `src/composables/useTouchpointForm.ts`, `src/components/crm/touchpoints/TouchpointLogModal.vue`, `src/components/crm/touchpoints/QuickAddPersonForm.vue`
- Modify: `src/components/shared/layout/AppShell.vue` (mount modal once; mobile header button), `src/components/shared/layout/AppSidebar.vue` ("Log touchpoint" button), `StakeholderDetailView.vue`, `OrganisationDetailView.vue` (prefilled open)

**Interfaces:**

- Produces: `TouchpointPrefill = { stakeholderIds?: string[]; clientId?: string; opportunityIds?: string[] }`; `TouchpointDraft = { id?: string; date: string; typeId: string; subject: string; notes: string; stakeholderIds: string[]; externalAttendeeNames: string[]; internalAttendeeIds: string[]; clientId?: string; clientIdTouched: boolean; opportunityIds: string[]; nextStepText: string; nextStepDueDate: string; nextStepOwnerId: string; stageChanges: Record<string, string>; links: ResourceLink[]; alertAcknowledged: boolean }`; `emptyDraft(prefill: TouchpointPrefill, today: string, currentStaffId: string, defaultTypeId?: string): TouchpointDraft`; `draftFromEngagement(e: Engagement): TouchpointDraft`; `defaultUnitFor(stakeholderIds: string[], stakeholders: Map<string, Stakeholder>, index: OrgIndex): string | undefined` (LCA of their units); `validateTouchpointDraft(d: TouchpointDraft, alerts: TagAlert[]): string[]`; `draftToEngagement(d: TouchpointDraft, meta: { id: string; createdBy: string; now: string; prev?: Engagement; stakeholders: Map<string, Stakeholder> }): Engagement` (`fromStageId` = the matching entry in `prev.stageChanges` when present, else the person's current `journeyStageId`); `useTouchpointLogStore` → `{ isOpen; prefill; editingId; open(prefill?: TouchpointPrefill): void; openEdit(id: string): void; close(): void }`.

Validation messages (exact): "Date is required.", "Choose a touchpoint type.", "Subject is required.", "Add at least one person.", "Notes are required.", "A next step needs a due date and an owner.", "Confirm you have approval to engage despite the alert." (only when `hasDangerAlert` and not acknowledged). Unit auto-follows `defaultUnitFor` until the user edits it (`clientIdTouched`). Alerts = `collectTagAlerts` over selected people's tags + tags of every unit in their paths + the chosen unit's path. Permission to open: `hasAccess('engagements','create') || hasAccess('engagements','edit') || isAdmin`.

- [ ] **Step 1: Write failing tests**

```ts
it('defaults the unit to the common ancestor', () =>
  expect(defaultUnitFor(['p1', 'p2'], people, idx)).toBe('uk'));
it('requires people and core fields', () =>
  expect(
    validateTouchpointDraft({ ...emptyDraft({}, '2026-11-27', 'st_1'), typeId: '' }, []),
  ).toEqual([
    'Choose a touchpoint type.',
    'Subject is required.',
    'Add at least one person.',
    'Notes are required.',
  ]));
it('accepts named attendees instead of records', () =>
  expect(
    validateTouchpointDraft(valid({ stakeholderIds: [], externalAttendeeNames: ['A. Guest'] }), []),
  ).toEqual([]));
it('requires due date and owner with a next step', () =>
  expect(
    validateTouchpointDraft(valid({ nextStepText: 'Send deck', nextStepDueDate: '' }), []),
  ).toContain('A next step needs a due date and an owner.'));
it('requires acknowledgement for danger alerts', () => {
  expect(validateTouchpointDraft(valid({}), [danger])).toContain(
    'Confirm you have approval to engage despite the alert.',
  );
  expect(validateTouchpointDraft(valid({ alertAcknowledged: true }), [danger])).toEqual([]);
});
it('maps a draft to an engagement', () => {
  const e = draftToEngagement(
    valid({
      nextStepText: 'Send deck',
      nextStepDueDate: '2026-12-01',
      nextStepOwnerId: 'st_1',
      stageChanges: { p1: 'met' },
    }),
    meta,
  );
  expect(e.nextStep).toEqual({ text: 'Send deck', dueDate: '2026-12-01', ownerId: 'st_1' });
  expect(e.stageChanges).toEqual([
    { stakeholderId: 'p1', fromStageId: 'contacted', toStageId: 'met' },
  ]);
});
it('round-trips an existing engagement', () =>
  expect(draftToEngagement(draftFromEngagement(existing), { ...meta, prev: existing })).toEqual({
    ...existing,
    updatedAt: meta.now,
  }));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement util, store, composable, modal (single column on mobile, date defaults today, people multi-select showing unit path, inline `QuickAddPersonForm` creating a person via `crmStore.saveStakeholder` and selecting it, our attendees default current user, next step section, per-person optional stage select, links, inline alerts with acknowledgement checkbox) → **Step 4:** `npm run test -- src/utils/touchpointForm.test.ts` PASS; `npm run lint:types` exit 0.
- [ ] **Step 5:** Manual: log a touchpoint from the sidebar on mobile width (375px) in under 30 s; for a person in a Restricted unit, the warning shows; for No-go the save is blocked until acknowledged.
- [ ] **Step 6: Commit** — `feat: add quick-log touchpoint modal with alerts and inline person creation`

### Task 21: Touchpoints tab, timeline and next steps

**Files:**

- Create: `src/utils/touchpointFilters.ts`, `src/utils/touchpointFilters.test.ts`, `src/views/crm/TouchpointsView.vue`, `src/components/crm/touchpoints/TouchpointTimeline.vue`, `NextStepItem.vue`
- Modify: `src/router/index.ts` (`touchpoints` → new view), `StakeholderDetailView.vue` (Timeline tab, default), `OrganisationDetailView.vue` (Touchpoints tab)
- Delete: `src/views/EngagementsView.vue`, `src/composables/useEngagements.ts`

**Interfaces:**

- Produces: `TouchpointFilters = { scope: string; subUnits: boolean; typeIds: string[]; staffIds: string[]; stakeholderIds: string[]; from: string; to: string; openNextStep: boolean }`; `TOUCHPOINT_FILTER_SCHEMA`; `filterTouchpoints(list: Engagement[], f: Partial<TouchpointFilters>, ctx: { index: OrgIndex }): Engagement[]` (scope matches `clientId` in subtree; `staffIds` matches `internalAttendeeIds` or `createdBy`; `from`/`to` inclusive calendar dates; result sorted newest first, ties by `createdAt` desc); `TouchpointTimeline` props `{ engagements: Engagement[]; showUnit?: boolean; editable: boolean }` (type icon/colour from config, people links, staff, notes, links, stage changes, `NextStepItem`, edit → `touchpointLog.openEdit`, delete → confirm → `crmStore.deleteTouchpoint`); `NextStepItem` props `{ step: NextStep; target: { kind: 'touchpoint' | 'opportunity'; id: string } }` (overdue styling via `isOverdue`, complete button → `crmStore.completeNextStep`).

- [ ] **Step 1: Write failing tests**

```ts
it('includes sub-units by default scope', () =>
  expect(ids(filterTouchpoints(list, { scope: 'uk', subUnits: true }, ctx))).toEqual(['t3', 't1']));
it('matches staff by attendance or author', () =>
  expect(ids(filterTouchpoints(list, { staffIds: ['st_2'] }, ctx))).toEqual(['t2', 't1']));
it('treats the date range inclusively', () =>
  expect(ids(filterTouchpoints(list, { from: '2026-11-01', to: '2026-11-01' }, ctx))).toEqual([
    't1',
  ]));
it('filters open next steps', () =>
  expect(ids(filterTouchpoints(list, { openNextStep: true }, ctx))).toEqual(['t3']));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement (view = filter bar with removable chips and clear-all via `useUrlFilters`, then `TouchpointTimeline` with `showUnit`; "Log touchpoint" button); delete old view/composable → **Step 4:** `npm run test -- src/utils/touchpointFilters.test.ts` PASS; `npm run lint` exit 0.
- [ ] **Step 5:** Manual: edit a touchpoint to remove a person → their "last touched" updates; delete → falls back to the previous touchpoint; complete a next step → overdue badge clears.
- [ ] **Step 6: Commit** — `feat: add touchpoints tab, shared timeline and next-step completion`

## Phase 6 — Opportunities

### Task 22: Opportunities

**Files:**

- Create: `src/utils/opportunityFilters.ts`, `src/utils/opportunityFilters.test.ts`, `src/views/crm/OpportunitiesView.vue`, `src/views/crm/OpportunityDetailView.vue`, `src/composables/useOpportunityDetail.ts`, `src/components/crm/opportunities/OpportunityTable.vue`, `OpportunityFormModal.vue`
- Modify: `src/router/index.ts`, `src/constants/crmNav.ts`, `OrganisationDetailView.vue` (Opportunities tab + **New Opportunity**), `StakeholderDetailView.vue` (Opportunities tab), `CrmGlobalSearch.vue` (enable opportunity results)

**Interfaces:**

- Consumes: Task 16 `isInfluenced`, `isSingleThreaded`, `stageCategory`, `opportunityRevenue`.
- Produces: `OpportunityFilters = { q: string; scope: string; subUnits: boolean; stageIds: string[]; categories: string[]; strategicValues: string[]; minValueScore: string; leadIds: string[]; sectorIds: string[]; marketIds: string[]; regionIds: string[]; tagIds: string[]; influenced: boolean; singleThreaded: boolean; minEstimated: string; maxEstimated: string; archived: boolean }`; `OPPORTUNITY_FILTER_SCHEMA`; `filterOpportunities(list: Opportunity[], f: Partial<OpportunityFilters>, ctx: { index: OrgIndex; stages: Map<string, ConfigItem>; stakeholders: Map<string, Stakeholder>; engagements: Engagement[] }): Opportunity[]` (numeric strings parsed, invalid ignored; missing `estimatedValue` excluded only when a range is set); `OpportunityTable` props `{ opportunities: Opportunity[]; showUnit?: boolean }` (stage chip, category, strategic value, value score, lead, estimated value, revenue, influenced / single-thread badges); `OpportunityFormModal` props `{ isOpen: boolean; opportunity?: Opportunity; presetClientId?: string; presetStakeholderIds?: string[] }` emits `close`, `saved: [id: string]` (external ref field labelled with `settings.crm.externalRefLabel`; value score input = `ScoreScale` on `scoringModel.opportunityValueScale`, hidden if no model); `useOpportunityDetail(id: Ref<string>)` → `{ opportunity; stakeholders; touchpoints (involving its people or listing it); projects; revenue; influenced; singleThreaded; linkProject(projectId: string): Promise<void>; canCreateProject: ComputedRef<boolean> }`.

List view = filter bar with chips and clear-all via `useUrlFilters` + `OpportunityTable` + New opportunity. Detail page per spec §9.8 (breadcrumbs from its unit), including unit picker reassignment in the edit form and **Create project** (`ProjectCreateModal` with `presetClientId = opportunity.clientId`; on `created` → `linkProject`; disabled with hint "Assign an organisation before creating a project" when no unit).

- [ ] **Step 1: Write failing tests**

```ts
it('filters by category through stages', () =>
  expect(ids(filterOpportunities(list, { categories: ['won'] }, ctx))).toEqual(['o3']));
it('filters influenced and single-threaded', () => {
  expect(ids(filterOpportunities(list, { influenced: true }, ctx))).toEqual(['o1']);
  expect(ids(filterOpportunities(list, { singleThreaded: true }, ctx))).toEqual(['o2']);
});
it('applies estimated value range and ignores bad numbers', () => {
  expect(ids(filterOpportunities(list, { minEstimated: '50000' }, ctx))).toEqual(['o1']);
  expect(ids(filterOpportunities(list, { minEstimated: 'abc' }, ctx))).toEqual(['o1', 'o2', 'o3']);
});
it('scopes to sub-units', () =>
  expect(ids(filterOpportunities(list, { scope: 'grp', subUnits: true }, ctx))).toEqual([
    'o1',
    'o2',
  ]));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npm run test -- src/utils/opportunityFilters.test.ts` PASS; `npm run lint` exit 0.
- [ ] **Step 5:** Manual: create an opportunity on a department, create a project from it, approve a quote on that project → revenue shows on the opportunity and rolls up on the parent organisation.
- [ ] **Step 6: Commit** — `feat: add opportunities with influence, risk and project linking`

## Phase 7 — Insights & reminders

### Task 23: Insight metrics

**Files:**

- Create: `src/utils/insights.ts`, `src/utils/insights.test.ts`

**Interfaces:**

- Consumes: Tasks 9, 16, 18.
- Produces: `InsightsData = RollupData & { stageHistory: StageHistoryEntry[]; journeyStages: ConfigItem[]; touchpointTypes: Map<string, ConfigItem>; settings: CrmSettings; scoringModel: ScoringModel | null }`; `InsightsScope = { scope?: string; subUnits: boolean; relationship?: OrganisationRelationship; ownerIds?: string[]; marketIds?: string[]; sectorIds?: string[]; archetypeIds?: string[] }`; `scopeInsightsData(data: InsightsData, s: InsightsScope): InsightsData` (people filtered as Task 18; touchpoints kept when they list a kept person or sit in scope; opportunities when in scope or linked to a kept person); `computeKpis(data, range: { start: Date; end: Date }, now: Date): { activeStakeholders: number; activeRelationships: number; opportunitiesIdentified: number; opportunitiesInfluenced: number; introductions: number; nextStepCompletion: number | null; valueInfluenced: number }` (`opportunitiesIdentified` = `createdAt` in range; `introductions` = touchpoints in range whose type `countsAsIntroduction`; `opportunitiesInfluenced` counts influenced opportunities with `involvedAt` in range; `nextStepCompletion` = steps due in range completed on/before their due date ÷ steps due in range, `null` if none); `computeFunnel(data, range): { stageId: string; current: number; enteredInPeriod: number; conversionFromPrevious: number | null }[]` (journey stage order; conversion = entered this stage in range ÷ entered previous stage in range, `null` when the previous is 0 or for the first stage); `medianDaysToFirstMeeting(data): number | null` (per person: first touchpoint → first touchpoint whose type `countsAsMeeting`; people without both skipped); `activityByStaff(data, range): { staffId: string; touchpoints: number; introductions: number }[]` (desc by touchpoints); `activityByMarket(data, range): { marketId: string; touchpoints: number }[]` (person's market, else `'none'`); `topOrganisations(data, opts: { depth: number; metric: 'revenue' | 'pipeline' | 'people' | 'importance'; limit: number; now: Date }): { clientId: string; value: number }[]` (units at `depth` from roots, 0 = top level; importance = `acct`-style first organisation rating value, unscored excluded); `mapPoints(data, now: Date): { stakeholderId: string; x: number; y: number; tierId?: string; opacity: number }[]` (axes from `scoringModel.map` via `mapValue` onto 0–1; people missing either value omitted; opacity = `max(0.15, recencyRatio)`).

- [ ] **Step 1: Write failing tests**

```ts
it('counts identified vs influenced and introductions', () =>
  expect(
    pick(computeKpis(data, nov, now), [
      'opportunitiesIdentified',
      'opportunitiesInfluenced',
      'introductions',
    ]),
  ).toEqual({ opportunitiesIdentified: 3, opportunitiesInfluenced: 1, introductions: 2 }));
it('computes next-step completion or null', () => {
  expect(computeKpis(data, nov, now).nextStepCompletion).toBe(0.5);
  expect(computeKpis(emptyData, nov, now).nextStepCompletion).toBeNull();
});
it('builds funnel conversions in stage order', () =>
  expect(
    computeFunnel(data, nov).map((s) => [s.stageId, s.enteredInPeriod, s.conversionFromPrevious]),
  ).toEqual([
    ['identified', 4, null],
    ['contacted', 2, 0.5],
    ['met', 1, 0.5],
    ['engaged', 0, 0],
    ['advocate', 0, null],
  ]));
it('returns null median without meetings', () =>
  expect(medianDaysToFirstMeeting(noMeetings)).toBeNull());
it('takes the median days to first meeting', () => expect(medianDaysToFirstMeeting(data)).toBe(14));
it('ranks top-level organisations by revenue', () =>
  expect(topOrganisations(data, { depth: 0, metric: 'revenue', limit: 2, now })).toEqual([
    { clientId: 'grp', value: 15000 },
    { clientId: 'riv', value: 4000 },
  ]));
it('omits unscored people from the map', () =>
  expect(mapPoints(data, now).map((p) => p.stakeholderId)).not.toContain('p3'));
it('scopes data to an organisation subtree', () =>
  expect(
    scopeInsightsData(data, { scope: 'riv', subUnits: true }).stakeholders.map((s) => s.id),
  ).toEqual(['p4']));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npm run test -- src/utils/insights.test.ts` PASS.
- [ ] **Step 5: Commit** — `feat: add relationship insight metrics`

### Task 24: Insights dashboard

**Files:**

- Create: `src/views/crm/CrmInsightsView.vue`, `src/composables/useCrmInsights.ts`, `src/components/crm/insights/InsightsKpis.vue`, `StageFunnel.vue`, `InfluenceMap.vue`, `TopOrganisations.vue`, `ActivityPanel.vue`, `OverdueActionsTable.vue`, `CoverViewTable.vue`, `OpportunityStageSummary.vue`
- Modify: `src/router/index.ts` (`insights`), `src/constants/crmNav.ts` (Insights first)

**Interfaces:**

- Consumes: Task 23; `CrmPeriodToggle`, `OrgUnitPicker`, `useUrlFilters`.
- Produces: `useCrmInsights()` → `{ period: Ref<CrmPeriod>; scope (URL filters per `InsightsScope`); data: ComputedRef<InsightsData>; range; kpis; funnel; points; topOrgs; activity; overdue; cover }`.

Widgets per spec §9.9: KPI tiles (`AppStatCard`); funnel bars (vue-chartjs `Bar`); influence map as SVG (quadrant labels from model, dot colour from tier colour, opacity from point, keyboard-focusable dots with name tooltip, click → profile; empty state when no model/map); top organisations with depth + metric selects; activity by staff and market (bar); overdue actions and cover view tables linking to records; opportunity stage summary (influenced only, stage, strategic value, lead). Empty states for every widget.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify** — `npm run lint` exit 0; `npm run build` exit 0; manual: switch Week/Month/Quarter/Year and scope to one organisation → all widgets update; URL reflects scope.
- [ ] **Step 3: Commit** — `feat: add CRM insights dashboard`

### Task 25: Reminders

**Files:**

- Create: `src/utils/reminders.ts`, `src/utils/reminders.test.ts`, `src/composables/useCrmReminders.ts`, `src/components/crm/MyRelationshipsPanel.vue`
- Modify: `src/components/shared/layout/AppSidebar.vue` (nav item `badge?: number`; CRM badge), `src/views/crm/CrmInsightsView.vue` (panel), `src/views/MyDataView.vue` (compact card)

**Interfaces:**

- Produces: `ReminderItem = { kind: 'next_step'; source: 'touchpoint' | 'opportunity'; id: string; text: string; dueDate: string } | { kind: 'inactive'; stakeholderId: string; lastTouchpointAt?: string }`; `myReminders(staffId: string, data: { stakeholders: Stakeholder[]; engagements: Engagement[]; opportunities: Opportunity[]; settings: CrmSettings }, now: Date): ReminderItem[]` (overdue incomplete next steps owned by `staffId`, then non-archived people whose `ownerId` is `staffId` and `isInactive`; next steps sorted by due date asc, inactive by last touched asc with never-touched first); `useCrmReminders()` → `{ items: ComputedRef<ReminderItem[]>; count: ComputedRef<number> }` (calls `crmStore.ensureLoaded()` only when `hasAccess('crm')`, on first use).

- [ ] **Step 1: Write failing tests**

```ts
it('lists only my overdue, incomplete next steps', () =>
  expect(
    myReminders('st_1', data, now)
      .filter((r) => r.kind === 'next_step')
      .map((r) => r.id),
  ).toEqual(['t1', 'o2']));
it('lists my inactive people, never-touched first', () =>
  expect(
    myReminders('st_1', data, now)
      .filter((r) => r.kind === 'inactive')
      .map((r) => r.stakeholderId),
  ).toEqual(['p9', 'p2']));
it('ignores archived people and others’ steps', () =>
  expect(myReminders('st_1', data, now).map(idOf)).not.toContain('p5'));
```

- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** `npm run test -- src/utils/reminders.test.ts` PASS; `npm run lint:types` exit 0; manual: seeded overdue next step shows a badge on CRM for its owner.
- [ ] **Step 5: Commit** — `feat: add in-app CRM reminders`

## Finish

### Task 26: Tighten types, clean up, document

**Files:**

- Modify: `src/types/index.ts` (remove `ClientContact`, `ClientType`, `EngagementType`, `Client.type`, `Client.contacts`, `Engagement.type`, `Engagement.actionItems`; make `Client.tagIds`, `Engagement.typeId/stakeholderIds/opportunityIds/stageChanges/links/createdAt/createdBy` required; `Client.contactEmail`, `Client.sectorId`, `Engagement.clientId` optional; `Client.createdAt/updatedAt` required), `src/constants/permissions.ts` (crm action label stays `manage_contacts`), every file the compiler then flags, `README.md` (CRM section: organisation tree, people, tags, scoring, Admin › Lists/Settings/Scoring, `npm run test`)
- Delete: any now-unused file left by Tasks 16–21 (verify with `grep`)

- [ ] **Step 1:** Tighten types; fix compiler errors (drop redundant `?? []` only where the field became required).
- [ ] **Step 2:** `grep -rnE "ClientContact|EngagementType|\.contacts\b|actionItems|'modify'" src` → no matches.
- [ ] **Step 3: Verify** — `npm run test` → all PASS; `npm run lint` → exit 0; `npm run build` → exit 0; `npm run health-check` → grade A–C.
- [ ] **Step 4:** Manual smoke (dev overlay reset first): create a 3-level internal structure, add a person deep in it, log a touchpoint with a next step and stage change, rescore them, create an opportunity and a project from it, check organisation roll-ups, Insights and the reminder badge.
- [ ] **Step 5: Commit** — `refactor: remove legacy client contact and engagement fields` then `docs: document CRM relationships and admin configuration`
