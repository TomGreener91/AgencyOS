# CRM Relationships & Configurable Foundation — Design

- **Date:** 2026-11-27
- **Branch:** `feat/crm-relationships` (from `feat/vue3-migration` @ `b8741d9`)
- **Sources:** "CD'CRM – Briefing Notes", "CD'CRM Pilot", the stakeholder scoring key (relationship / importance / frequency / holder / star markers), and team feedback on open-sourcing
- **Status:** Draft for approval

## 1. Intent

Turn the AgencyOS CRM from a flat client list into a **relationship tracker built on two first-class records: people and organisations**. People are tracked individually (who we know, how well, how influential), and they sit inside a real organisation structure, so we can see an account as a whole — e.g. everything we do with the Environment Agency, its value, its departments, and who our main contacts are — as well as each person in it. The internal side (the wider group we work within, ~40k people, hundreds of departments) is modelled the same way.

The tracker has three jobs (from the pilot doc):

- **Memory** — a living record of relationships and touchpoints that survives people changing roles or leaving.
- **Influence** — a consistent, explainable measure of each stakeholder's (and organisation's) value.
- **Proof** — visibility of the opportunities identified and influenced.

AgencyOS is due to be **open sourced**. Anything another company would name or tune differently must be managed in Admin, never in code. The pilot documents are one company's configuration of this tool, not its specification; their names and numbers ship as example seed data.

## 2. Goals, non-goals, anti-goals

**Goals**

- A generic, admin-managed configuration foundation usable app-wide.
- A nestable **organisation tree** (internal and external) with roll-ups at every level; projects, people, opportunities and touchpoints attach at any level and can be reassigned later.
- Admin-defined **tags** (grouped, with icon, colour, featured flag, optional alert) attachable to people, organisations, opportunities and touchpoints.
- Stakeholder records with main-contact flag, role history, playbooks, connections, scoring with history, journey stages, contact cadence.
- Touchpoints linked to real people records, with structured next steps and stage changes; fast quick-log from anywhere.
- Opportunity records separate from delivery projects, with "influenced" and single-thread risk detection.
- A relationship Insights dashboard (KPIs, funnel, 2x2 influence map, activity, overdue actions, opportunities, cover view).
- Fast navigation: filters on every CRM list, organisation-scope filtering that includes sub-units, a searchable organisation tree, and a global CRM search.
- In-app reminders for overdue next steps and inactive relationships.

**Non-goals (this branch)**

- Read/write permissions and Firestore rules hardening (existing page-level gating stays as is).
- Any bulk import (CSV/Excel). People, organisations and departments are added one at a time as needed.
- Data migration — there is no live data; seed data is rewritten (§7.6).
- CRM One / Monday / Mural integration (external IDs are references only).
- World map, network-graph visualisation, AI features, leadership packs, branding.
- Email/push reminders (in-app only).
- File uploads on profiles (links/URLs only).
- Multi-currency and i18n (GBP / en-GB stays, via one shared formatter in new code).
- Moving Projects/Quotes/Leave/Hardware/Rate-band lists and levy/uplift/contingency onto Admin config — a follow-up PR on the same foundation.
- Reworking existing Sectors/Regions/Offices/Teams admin tabs.
- Server-side aggregation (expected scale: hundreds to low thousands of organisation units, hundreds of people, low thousands of touchpoints; aggregate client-side).

**Anti-goals** (failure even if it technically works)

- Company-specific names or numbers hardcoded in code.
- Re-creating CRM One (pipeline/financial system of record).
- Scores overwritten in place — history must persist.
- Logging friction: a quick-log touchpoint must be doable in ~30 seconds on mobile.
- Getting lost: with hundreds of units, any person, unit or opportunity must be reachable in a few keystrokes.
- Breaking existing client → project → quote flows.

## 3. Constraints

- Project conventions in `AGENTS.md`: Vue 3 SFC order `template → script setup → style`; `ref()` over `reactive()`; composables when script > 50 lines; Pinia setup stores per domain (`*.store.ts`), `storeToRefs`; dynamic route imports; `logger` not `console`; JSDoc one-liner on exports; visible error UI (toast/banner); Tailwind 4 logical properties only; recurring utility chains extracted to `@layer components` in `main.css`; Lucide icons with `currentColor`.
- All persistence goes through `IDataProvider` (`src/services/types.ts`) and its Firestore implementation (`src/services/firebase.service.ts`), using the existing `handleCommand` / `sanitizeRecord` helpers.
- `wipeDatabase` / `seedDatabase` must cover every new collection and sub-collection (dev reset via `DevOverlay`).
- Charts use the existing `chart.js` + `vue-chartjs` dependencies.
- **Vitest** is added as a dev dependency (approved) with an `npm run test` script, for unit tests on pure utilities only (config registry helpers, organisation tree, roll-ups, scoring, cadence/overdue, influenced, funnel conversions, filter/URL serialisation). Component tests are out of scope.

## 4. Approaches considered

**Configuration storage**

|     | Approach                                                                                                                                                    | Trade-off                                                                                                                    | Verdict    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------- |
| A   | **Generic config-list engine**: one item shape, a code registry declaring each list's fields, one generic admin editor; scalar settings in one settings doc | One code path; a new list ≈ a registry entry. Registry shape needs care; complex models (scoring) still get a bespoke editor | **Chosen** |
| B   | One JSON settings document per module                                                                                                                       | Fewest reads; but concurrent admin edits overwrite each other, ids/archiving hand-rolled, still a bespoke form per module    | Rejected   |
| C   | Keep the bespoke per-list pattern (`AdminSectorsTab` style)                                                                                                 | No new concepts; ~25 lists × ~400 lines, drift between tabs                                                                  | Rejected   |

**Organisation structure**

|     | Approach                                                                                                                         | Trade-off                                                                                                                | Verdict    |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------- |
| A   | **One organisation tree**: `Client` gains `parentId` + unit type; any unit can hold people, projects, opportunities, touchpoints | One concept, one picker, nested groups/companies/departments to any depth; roll-ups and path display need tree utilities | **Chosen** |
| B   | Organisations plus a separate nested Departments record                                                                          | Simpler for a single level; two trees, two pickers, cannot nest companies within a group                                 | Rejected   |
| C   | Separate "business units" config list for the internal side                                                                      | Cannot represent a 40k-person, hundreds-of-departments group                                                             | Rejected   |

**Workflow statuses**: generic workflow states the code branches on (project status, quote/leave/allocation status, etc.) stay as hardcoded unions. Only CRM **opportunity stages** are admin-defined stages mapped to fixed system categories (`open | won | lost`), so code reasons on categories while admins rename/add/reorder stages.

## 5. Configurability rule

> Would another company name or tune this differently? → Admin config. Is it a generic workflow state the code branches on? → hardcoded is fine.

**Admin-managed (this branch)**: organisation unit types, markets, archetypes, leadership levels, touchpoint types, journey stages, opportunity stages, playbook sections, tag groups, tags, scoring model, CRM settings.

**Data, not config**: the organisation tree itself (groups, companies, departments) — every organisation has its own structure, so units are created and moved on the Organisations pages, not in Admin lists.

**Hardcoded (generic)**: organisation relationship (`internal | external`), contact cadence options, connection types, opportunity strategic value (`low | medium | high`), client status, all non-CRM workflow statuses, £/en-GB formatting, the "AgencyOS" product name.

Existing admin lists reused as-is: sectors, regions, offices, teams.

## 6. Part 1 — Foundation

### 6.1 Config-list engine

**Item shape** (`src/types/config.ts`):

```ts
export type ConfigItem = {
  id: string;
  name: string;
  order: number; // for ordered lists; ties broken by name
  archived?: boolean;
  description?: string;
  color?: UiColor; // existing palette in components/shared/ui/uiColors.ts
  icon?: IconKey; // key into the curated icon registry
  parentId?: string; // e.g. tag → tag group
  category?: string; // e.g. opportunity stage → 'open' | 'won' | 'lost'
  attrs?: Record<string, string | number | boolean | string[]>;
};
```

**Registry** (`src/config/configLists.ts`) declares every list. It holds structure, not company values:

```ts
defineConfigList({
  key: 'touchpointTypes',
  label: 'Touchpoint types',
  area: 'CRM',
  ordered: true,
  fields: { color: true, icon: true, description: true },
  attrs: [
    { key: 'countsAsIntroduction', label: 'Counts as an introduction', type: 'boolean' },
    { key: 'countsAsMeeting', label: 'Counts as a meeting', type: 'boolean' },
  ],
});
```

Supported field/attr types: `text`, `number`, `boolean`, `select` (fixed options), `multiselect`, `reference` (parent list). `category` options are declared per list.

**Lists registered in this branch**

| Key                     | Area   | Extras                                                                                                                |
| ----------------------- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| `organisationUnitTypes` | CRM    | ordered, icon (e.g. Group, Company, Division, Directorate, Department, Team). Label only — no behaviour depends on it |
| `markets`               | CRM    | description                                                                                                           |
| `archetypes`            | CRM    | description                                                                                                           |
| `leadershipLevels`      | CRM    | ordered                                                                                                               |
| `touchpointTypes`       | CRM    | icon, colour, `countsAsIntroduction`, `countsAsMeeting`                                                               |
| `journeyStages`         | CRM    | ordered, colour; order defines the funnel                                                                             |
| `opportunityStages`     | CRM    | ordered, colour, `category: open \| won \| lost`                                                                      |
| `playbookSections`      | CRM    | ordered, description (help text shown in the playbook form)                                                           |
| `tagGroups`             | Shared | `selection: single \| multi`, `appliesTo: multiselect(stakeholder, organisation, opportunity, touchpoint)`            |
| `tags`                  | Shared | `parentId` → tag group, icon, colour, `featured`, `alertLevel: none \| info \| warning \| danger`, `alertMessage`     |

**Storage**: each list is a sub-collection `configurations/master/{listKey}` (same path style as today's sectors/regions/teams). `wipeDatabase` derives the list keys from the registry.

**Data service**: generic methods on `IDataProvider`:

```ts
getConfigList(key: ConfigListKey): Promise<ConfigItem[]>;
saveConfigItem(key: ConfigListKey, item: ConfigItem): Promise<ConfigItem>;   // create or update
archiveConfigItem(key: ConfigListKey, id: string, archived: boolean): Promise<void>;
reorderConfigList(key: ConfigListKey, orderedIds: string[]): Promise<void>; // batched
```

Items are never hard-deleted (records keep their references).

**Store**: new `src/stores/configLists.store.ts` — loads all registered lists once (`ensureLoaded`), exposes `items(key, { includeArchived })`, `lookup(key)` (Map by id), `refresh(key)`. The existing `config.store.ts` is untouched.

**Admin UI**: new Admin tab **Lists** — left: registered lists grouped by `area`; right: table + generated add/edit modal from the registry schema, archive/restore, up/down reordering for ordered lists, duplicate-name guard (mirrors `AdminSectorsTab` behaviour including "restore archived duplicate"). Tags display grouped by tag group.

### 6.2 Icon registry & colours

- `src/constants/icons.ts`: a curated map `IconKey → Lucide component` (~50 icons suited to tags/types/unit types: star, shield, flag, alert-triangle, crown, handshake, target, eye, ban, lock, sparkles, users, building, building-2, landmark, network, globe, phone, video, mail, calendar, presentation, file-text, link, etc.). Forks extend this file. Importing all Lucide icons is rejected (bundle size).
- Colours use the existing `UiColor` palette (`uiColors.ts`) so Tailwind classes stay static and contrast stays consistent; arbitrary hex is rejected.
- Shared display components: `AppTagChip.vue` (icon + label, colour), `AppTagIcons.vue` (featured tags as compact icons with accessible label), alert banner for tag alerts.

### 6.3 Settings document

`configurations/master/settings/crm` (single doc), edited in a new Admin tab **Settings** (CRM section now; other modules add sections later):

| Key                 | Default (seed)   | Use                                                      |
| ------------------- | ---------------- | -------------------------------------------------------- |
| `inactiveAfterDays` | 60               | Inactive threshold when a stakeholder has no cadence     |
| `rescoreAfterDays`  | 30               | "Needs rescoring" flag                                   |
| `externalRefLabel`  | `"CRM ID"`       | Label for the external-system reference on opportunities |
| `organisationLabel` | `"Organisation"` | UI noun for organisation units in the CRM                |

### 6.4 Shared formatter

`src/utils/format.ts` with `formatCurrency(value, { compact? })` and `formatDate` helpers holding the single `en-GB` / `GBP` constant. All new CRM code uses it; existing `£` usages are only changed where CRM work already touches the file.

### 6.5 Debug login fix

The login page's "Debug Accounts" buttons (`LoginView.vue`) are not environment-gated and use a password in source. Gate the section (and `DevOverlay` provisioning) behind `import.meta.env.DEV`, and read the password from `VITE_DEBUG_ACCOUNT_PASSWORD`; hide the section if unset. Document the variable in `README.md` / `.env.example`.

## 7. Part 2 — CRM data model

New types in `src/types/crm.ts`; re-exported from `src/types/index.ts`.

### 7.1 Organisation tree (`clients` collection, `Client` type extended)

The `Client` type and collection keep their names (Projects and Quotes depend on them); the CRM UI calls them organisations via `organisationLabel`.

```ts
export type OrganisationRelationship = 'external' | 'internal';

export type Client = {
  id: string;
  name: string;
  parentId?: string; // undefined = top-level unit
  unitTypeId?: string; // organisationUnitTypes config
  relationship?: OrganisationRelationship; // set on top-level units only; descendants inherit
  sectorId?: string; // now optional (departments often inherit context)
  marketId?: string;
  regionId?: string;
  contactEmail?: string; // now optional
  status: 'Active' | 'Prospect';
  ownerIds: string[];
  tagIds: string[];
  latestScore?: ScoreSnapshot; // organisation-level ratings (§8)
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
};
```

- `type: ClientType` (`Company | Person`) and `contacts` are removed: people are stakeholders, and the unit type replaces Company/Person.
- **Inheritance**: `relationship` is read from the top-level ancestor; `sectorId`/`marketId`/`regionId` fall back to the nearest ancestor that sets them (displayed as inherited).
- **Moving units**: a unit can be re-parented (or made top-level) at any time; the UI blocks cycles. Its subtree, people, projects, opportunities and touchpoints move with it — nothing is copied, roll-ups simply recompute.
- **Archiving** a unit hides it (and, by default, its subtree) from pickers; records keep their references and show the unit as archived. Archiving never cascades writes.
- Pure helpers in `src/utils/orgTree.ts`: `buildTree`, `ancestorsOf`, `pathOf` (`"Acme Group › Acme UK › Water"`), `descendantIdsOf` (including self), `rootOf`, `resolveInherited`, `wouldCreateCycle`.
- Organisation score history: `clients/{id}/scores` (same `ScoreSnapshot` shape as people).

### 7.2 Stakeholder (`stakeholders` collection)

```ts
export type ContactCadence =
  'weekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'half_yearly' | 'yearly';
// cadence days: 7, 30, 61, 91, 182, 365

export type StakeholderConnectionType =
  'reports_to' | 'influences' | 'introduced_by' | 'works_with';

export type Stakeholder = {
  id: string;
  fullName: string;
  clientId: string; // required: their organisation unit, at any level
  isMainContact: boolean; // a main contact for their unit (and therefore its ancestors' roll-ups)
  jobTitle?: string;
  email?: string;
  phone?: string;
  profileUrl?: string;
  sectorIds: string[];
  marketId?: string;
  regionId?: string;
  leadershipLevelId?: string;
  archetypeId?: string;
  ownerId?: string; // primary relationship holder (Staff id)
  supportingOwnerIds: string[]; // other staff who know them
  journeyStageId?: string;
  cadence?: ContactCadence;
  tagIds: string[];
  connections: { stakeholderId: string; type: StakeholderConnectionType; note?: string }[];
  playbook: Record<string, string>; // playbookSectionId → text
  links: ResourceLink[];
  roleHistory: { clientId: string; jobTitle?: string; until: string }[]; // appended when clientId/jobTitle change
  // denormalised for lists/dashboard; maintained by the write paths in §7.7
  latestScore?: ScoreSnapshot;
  lastTouchpointAt?: string;
  nextStepDueAt?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string; // Staff id
  updatedAt: string;
};

export type ResourceLink = { id: string; label: string; url: string };
```

- Internal/external is **derived** from the person's unit (via its top-level ancestor), not stored.
- Internal stakeholders are people in the wider group, **not** AgencyOS `Staff`; no link between the two in this branch.
- Sub-collections: `stakeholders/{id}/scores` (append-only `ScoreSnapshot`s) and `stakeholders/{id}/stageHistory` (`{ id, fromStageId?, toStageId, changedAt, changedBy, touchpointId? }`, written whenever the stage changes, from a touchpoint or the profile).

### 7.3 Touchpoint (evolves `Engagement`, collection `engagements` kept)

```ts
export type Engagement = {
  id: string;
  date: string;
  typeId: string; // touchpointTypes config (replaces EngagementType union)
  subject: string;
  notes: string;
  clientId?: string; // unit the touchpoint is logged against; defaults to the people's common unit
  stakeholderIds: string[];
  internalAttendeeIds: string[]; // our staff present
  externalAttendeeNames: string[]; // people present who have no stakeholder record
  opportunityIds: string[];
  nextStep?: { text: string; dueDate: string; ownerId: string; completedAt?: string };
  stageChanges: { stakeholderId: string; fromStageId?: string; toStageId: string }[];
  links: ResourceLink[];
  alertAcknowledged?: boolean; // user confirmed a danger-level tag alert
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
};
```

A touchpoint's `clientId` is fixed at the time of logging, so history stays with the organisation even if the person later moves. `IDataProvider` gains `updateEngagement` and `deleteEngagement` (the permissions already expose edit/delete; the `'modify'` check in `useEngagements` becomes `'edit'`).

### 7.4 Opportunity (`opportunities` collection)

```ts
export type OpportunityStrategicValue = 'low' | 'medium' | 'high';

export type Opportunity = {
  id: string;
  name: string;
  description?: string;
  clientId?: string; // any unit; reassignable
  sectorId?: string;
  marketId?: string;
  regionId?: string;
  leadStaffId?: string;
  stageId: string; // opportunityStages config; category open|won|lost
  strategicValue: OpportunityStrategicValue;
  valueScore?: number; // on the scoring model's opportunity value scale (§8)
  estimatedValue?: number; // £, optional
  stakeholderIds: string[];
  involvedAt?: string; // date we became involved — drives "influenced"
  externalRef?: string; // e.g. CRM One ID; reference only
  projectIds: string[]; // linked AgencyOS delivery projects
  tagIds: string[];
  nextStep?: { text: string; dueDate: string; ownerId: string; completedAt?: string };
  notes?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
};
```

- **Influenced** = `involvedAt` is set and at least one touchpoint linked to one of the opportunity's stakeholders is dated on or before `involvedAt`.
- **Single-thread risk** = an `open`-category opportunity with ≤ 1 active linked stakeholder.
- **Revenue generated** = sum of `calculateApprovedProjectBudget` over linked projects' quotes — no CRM One financials.

### 7.5 Projects at any level

- `Project.clientId` may reference **any organisation unit** (a group, a company or a deep department).
- The project create and **edit** modals get an organisation picker (full path, searchable). Editing today does not allow changing the client; this branch adds **reassigning** a project to a different unit. Quotes reference the project, so they follow automatically.
- Every client picker in Projects/Quotes switches to the path-aware searchable picker (§9.2).
- On the organisation page, the existing **Create Opportunity** button (which creates a `Lead` project) is renamed **New Project**, and a new **New Opportunity** creates a CRM opportunity. An opportunity's **Create project** action pre-fills the project flow with the opportunity's unit and links the result (disabled with a hint when the opportunity has no unit).

### 7.6 Existing data

There is no live data to preserve (confirmed): **no migration**. Seed data (`initialData.ts`) is rewritten to the new shapes — config lists, scoring model, settings, an example internal group with a few levels, example external organisations with departments, stakeholders (converted from today's seed contacts), opportunities, projects at different levels, and touchpoints — using generic names only. Environments are reset via the dev overlay.

### 7.7 Denormalisation write paths

Kept in one service-level module (`src/services/crm.service.ts`) so every UI path is consistent:

- Logging/editing/deleting a touchpoint → recompute `lastTouchpointAt` and `nextStepDueAt` for affected stakeholders **from their touchpoints** (not incrementally, so concurrent edits self-heal on the next write); append `stageHistory` and update `journeyStageId` for each `stageChange`. Writes for one action go in a single batch.
- Changing a person's unit or job title → append `roleHistory`.
- Rescoring a person or organisation → append to its `scores`, set `latestScore`.

Organisation roll-ups are **not** denormalised; they are computed on read (§9.4).

## 8. Scoring model

Stored as one doc `configurations/master/settings/scoringModel`, edited in a bespoke Admin **Scoring** tab. It replaces the Ross-vs-pilot debate: both ship as the default seed, and admins can change either.

```ts
export type RatingScale = { min: number; max: number; labels: Record<number, string> };
export type ScoreSubject = 'stakeholder' | 'organisation';

export type ScoreDimension =
  | {
      id: string;
      kind: 'rating';
      name: string;
      description?: string;
      appliesTo: ScoreSubject[];
      scale: RatingScale;
      color: UiColor;
      archived?: boolean;
    }
  | {
      id: string;
      kind: 'composite';
      name: string;
      description?: string;
      appliesTo: ScoreSubject[];
      factors: {
        id: string;
        name: string;
        lowLabel: string;
        highLabel: string;
        archived?: boolean;
      }[];
      factorScale: RatingScale; // each factor scored on this scale; total = sum of active factors
      tiers: { id: string; name: string; minTotal: number; color: UiColor }[]; // highest matching minTotal wins
      color: UiColor;
      archived?: boolean;
    };

export type ScoringModel = {
  dimensions: ScoreDimension[];
  map: {
    xDimensionId: string;
    yDimensionId: string;
    quadrantLabels: [string, string, string, string];
  }; // TL, TR, BL, BR
  opportunityValueScale: RatingScale;
};

export type ScoreSnapshot = {
  id: string;
  values: Record<string, number>; // rating dimensionId → value
  factorValues: Record<string, number>; // composite factorId → value
  totals: Record<string, number>; // composite dimensionId → total (computed at save)
  tierIds: Record<string, string>; // composite dimensionId → tier id (computed at save)
  scoredAt: string;
  scoredBy: string;
  note?: string;
};
```

Pure functions in `src/utils/scoring.ts`: `compositeTotal`, `resolveTier`, `normaliseToScale` (for plotting composites on the map), `isRescoreDue`, `dimensionsFor(subject)`.

**Default seed**

- Rating "Relationship level" 0–5 (people): None, Limited, Reasonable, Good, Excellent, Trusted advisor.
- Rating "Importance" 0–5 (people): None, Little, Some, Significant, High, Crucial.
- Composite "Influence" (people): factors Decision power, Reach, Pipeline access, Advocacy (1–5 each, with the pilot's low/high descriptions, de-branded); tiers Tier 1 ≥ 16, Tier 2 ≥ 11, Tier 3 ≥ 4.
- Rating "Account importance" 0–5 (organisations).
- Map (people): x = Relationship level, y = Influence; quadrants e.g. "Develop", "Prioritise", "Monitor", "Maintain".
- Opportunity value scale 0–5.

Archived dimensions/factors keep their historical values in snapshots; they are hidden from new scoring. Organisation ratings are optional — a model with no `organisation` dimensions simply hides organisation scoring.

**Relationship recency** is not a score: it is shown as dot opacity on the map and a fading "last touched" indicator in lists, computed from `lastTouchpointAt` against the stakeholder's cadence (or `inactiveAfterDays`).

## 9. Part 3 — CRM experience

### 9.1 Navigation & routes

The sidebar keeps one **CRM** entry; the separate **Engagements** entry is removed and becomes the Touchpoints tab. A CRM sub-navigation (tabs under the page header) holds: **Insights · People · Organisations · Opportunities · Touchpoints**.

| Route                                                     | View                                                 |
| --------------------------------------------------------- | ---------------------------------------------------- |
| `/crm`                                                    | redirect → `/crm/people`                             |
| `/crm/insights`                                           | `CrmInsightsView`                                    |
| `/crm/people`, `/crm/people/:stakeholderId`               | `StakeholdersView`, `StakeholderDetailView`          |
| `/crm/organisations`, `/crm/organisations/:clientId`      | adapted `CrmView` (tree), adapted `ClientDetailView` |
| `/crm/opportunities`, `/crm/opportunities/:opportunityId` | `OpportunitiesView`, `OpportunityDetailView`         |
| `/crm/touchpoints`                                        | adapted `EngagementsView`                            |
| `/crm/:clientId`, `/engagements`                          | legacy redirects                                     |

Existing page permission ids (`crm`, `engagements`) continue to gate as today.

### 9.2 Filters & quick navigation

- **Global CRM search** in the CRM header (focus with `/`): type-ahead across people, organisation units (matched on name and full path) and opportunities; Enter jumps to the record.
- **Path-aware organisation picker** (extends `AppSearchableSelect`): matches on any segment of the path, shows the full path as the sub-label, and is used everywhere a unit is chosen (people, opportunities, touchpoints, projects).
- **Organisation scope filter** on every CRM list and the Insights page: pick a unit and toggle **include sub-units** (on by default). This is how "everything at the EA" or "everything in Acme UK › Water" is reached in one step.
- **Filter bar** on each list with the fields listed per view below, plus tags; active filters shown as removable chips with "clear all".
- **Filters live in the URL query**, so back/forward works and a filtered view can be bookmarked or shared. Serialisation helpers in `src/utils/filters.ts`.
- **Breadcrumbs** (the unit path) on organisation, person and opportunity pages; every crumb is a link.
- Cross-links everywhere: clicking a unit, person, owner or opportunity anywhere opens it (or, on lists, applies it as a filter).

### 9.3 People list

Filters: organisation scope (+ sub-units), internal/external, main contacts only, owner, sector, market, region, archetype, leadership level, journey stage, tier (per composite dimension), tags, overdue next step, inactive, needs rescoring, search. Columns: name + featured tag icons, unit path (truncated, full on hover), tier badge, stage, last touched (fading), next step due, owner. Desktop table, stacked cards on mobile.

### 9.4 Organisations

**Organisations tab**: a collapsible tree (internal and external roots in two sections) with search that expands to matches, each node showing unit type icon, people count, open opportunities and last touched. Actions: add top-level organisation, add sub-unit, move (re-parent with cycle guard), archive/restore.

**Organisation page** (any unit):

- **Header**: breadcrumb path, name, unit type, inherited/own sector-market-region, owners, featured tags, tag chips, alert banners for alert-level tags on this unit or any ancestor; organisation ratings with **Rescore** (when the scoring model has organisation dimensions).
- **Roll-ups** (this unit + all descendants; toggle to "this unit only"), with the dashboard period toggle:
  - Revenue (approved quotes on projects attached anywhere in the subtree)
  - Pipeline: open opportunities count and estimated value; opportunities influenced
  - People: count, by tier and by journey stage; main contacts count
  - Coverage: sub-units with at least one person / sub-units total
  - Activity: touchpoints in period; last touched; overdue next steps
  - Owners: staff who own relationships in the subtree
- **Main contacts** strip: people flagged `isMainContact` in the subtree, with tier, stage, owner, last touched.
- **Account map**: people grouped by sub-unit (one column/section per child unit, drill down by clicking a unit), each person a card coloured by tier with stage, owner and recency.
- **Tabs**: People · Sub-units · Opportunities · Projects · Touchpoints (timeline) · Links. Each tab uses the same filters as the main lists, pre-scoped to this unit.
- Actions: New person, New sub-unit, New opportunity, **New project**, Log touchpoint, Move, Archive.

Roll-up helpers live in `src/utils/orgRollups.ts` (pure, tested), composed in a `useOrganisationRollups` composable.

### 9.5 Stakeholder profile

- **Header**: breadcrumb path, name, role, main-contact badge, owner, featured tags, tag chips; alert banners for alert-level tags on the person **and** any unit in their path.
- **Scores panel**: each rating dimension rendered as a dot scale with labels (the style of the scoring key), composite total + tier, last scored date, **Rescore** (saves a new snapshot), score history list.
- **Tabs**: Timeline (touchpoints, newest first, with next steps and stage changes) · Playbook (one textarea per configured section, with help text) · Opportunities (linked, with stage/value/revenue) · Connections (list with type; add/remove; shows inverse links) · Links · Role history.
- Edit form for all profile fields, including **moving the person to another unit** (writes role history).

### 9.6 Quick-log touchpoint

A global **Log touchpoint** button in the app shell (visible where the user can create engagements) opens a mobile-friendly modal:

- date (today), type, people (multi-select stakeholder search showing unit path, with **inline "add person"**: name + unit picker + job title), our attendees (defaults to current user), subject, notes, unit (defaults to the selected people's common unit, editable), linked opportunities, next step (text, due date, owner — defaults to current user), optional stage change per person, links.
- Tag alerts for the selected people and their units appear inline. `danger` requires ticking an acknowledgement (stored as `alertAcknowledged`); `warning`/`info` are informational.
- Openable pre-filled from a profile, organisation or opportunity. The Touchpoints tab and organisation page use this same modal; the old per-page "Log Engagement" forms are removed. Touchpoints can be edited and deleted.
- In a single-select tag group, choosing a tag replaces the previous one from that group.

### 9.7 Next steps & reminders

- Next steps live on touchpoints and opportunities; mark complete inline wherever shown.
- In-app reminders: a sidebar badge on CRM with the count of the current user's overdue next steps + owned stakeholders past cadence/inactive threshold; a "My relationships" panel on the Insights page (and a compact card on My Data) listing them.

### 9.8 Opportunities

List with filters (organisation scope + sub-units, stage, category, strategic value, value score, lead, sector, market, region, tags, influenced, single-thread risk, estimated value range) and detail page (breadcrumb, fields, unit picker for **reassigning**, linked stakeholders with tiers, touchpoints involving them, linked projects with approved revenue, next step, risk flag, **Create project**).

### 9.9 Insights dashboard

Period toggle **Week · Month · Quarter · Year** (reusing the existing date-range logic, extracted to `src/utils/date.ts`), plus filters: organisation scope (+ sub-units), internal/external, owner, market, sector, archetype.

- **KPIs**: active stakeholders; active relationships (touched within cadence/threshold); opportunities influenced (period); next-step completion (completed by due date ÷ due in period); value influenced (sum of value scores of influenced opportunities).
- **Funnel**: current count per journey stage, and stage-to-stage conversions in the period from `stageHistory`, splittable by market and archetype.
- **Influence map**: scatter of stakeholders on the configured x/y dimensions with quadrant labels; dot colour = tier, opacity = recency; click → profile.
- **Top organisations**: units (at a chosen depth, default top level) ranked by revenue, pipeline, people or account importance; click → organisation page.
- **Activity**: touchpoints and introductions (`countsAsIntroduction`) by staff member and by market.
- **Effectiveness**: median days from first touchpoint to first meeting (`countsAsMeeting`); strategic introductions; opportunities identified vs influenced.
- **Overdue actions** and **Cover view** (open relationships with last touchpoint and next step, filter by owner) as compact tables.
- **Opportunity view**: influenced opportunities by stage with strategic value and lead.

All aggregation is client-side in composables over loaded collections.

## 10. Delivery order

1. **Foundation**: Vitest setup, config-list engine, registry, store, Admin Lists + Settings tabs, icon registry, tag components, formatter, debug-login fix.
2. **Data model**: organisation tree (types, `orgTree` utils, data-service changes), stakeholders, opportunities, touchpoint changes, `crm.service.ts` write paths, seed rewrite.
3. **Scoring**: scoring model, Admin Scoring tab, scoring utils.
4. **Navigation & organisations**: CRM sub-nav and routes, path-aware picker, global search, URL filters, Organisations tree, organisation page with roll-ups and account map; projects assignable/reassignable at any level.
5. **People**: list, profile, quick-log touchpoint, next steps, Touchpoints tab.
6. **Opportunities**: list, detail, organisation-page actions.
7. **Insights & reminders**: dashboard, reminder badge and panels.

Each step leaves the app working; the follow-up PR moves Projects/Quotes/Leave/Hardware/Rate-band lists and levy/uplift/contingency onto the same engine and settings doc.

## 11. Calls made by the designer (check these)

- Organisations are one nestable tree on the existing `Client` record (no separate departments record); unit types are an Admin list with no behaviour attached.
- Internal/external is set on top-level units and inherited; a person's internal/external is derived from their unit.
- Every person must belong to a unit (`clientId` required), at any level.
- Sector/market/region inherit from the nearest ancestor when not set on a unit.
- Moving a unit moves its whole subtree and everything attached; roll-ups recompute on read (not stored).
- Touchpoints record the unit at time of logging, so history stays with the organisation when a person moves.
- Opportunities are a separate record from Projects; the organisation page's "Create Opportunity" becomes "New Project" alongside a new "New Opportunity".
- Internal stakeholders are not linked to `Staff`.
- Touchpoints stay in the `engagements` collection (field changes, no rename); legacy `/engagements` and `/crm/:clientId` redirect.
- Stage changes are recorded in a `stageHistory` sub-collection, written from touchpoints or the profile.
- Relationship recency is a visual signal, not a score.
- Organisation value = money roll-ups plus optional Admin-defined organisation ratings (seeded with "Account importance").
- Danger-level tag alerts require an acknowledgement tick when logging; nothing is hard-blocked (permissions are out of scope).
- Existing Sectors/Regions/Offices/Teams tabs are left as they are.
- Curated icon set and the existing `UiColor` palette instead of free choice.
- CRM default landing tab is People. Dashboard periods are the calendar week/month/quarter/year containing today, with no previous-period comparison.
- Filters are URL-synced; organisation scope includes sub-units by default.
- New Admin tabs (Lists, Settings, Scoring) use the existing Admin page gating and `canManage`.
- The reminder badge loads a lightweight CRM summary lazily for users with CRM access, not on every page load for everyone.

## 12. Left to the builder

- Exact component breakdown, composable boundaries and file names beyond those named above.
- Admin editor interaction details (reorder control, grouping display, modal layout).
- Tree component interaction details (expand/collapse persistence, keyboard navigation) within accessibility norms.
- Chart choice per widget within `chart.js` (or plain SVG for the 2x2 and account map).
- The precise curated icon list.
- Mobile layout specifics within the stated responsiveness goals.
- Seed example content beyond the defaults listed in §6.3 and §8.
