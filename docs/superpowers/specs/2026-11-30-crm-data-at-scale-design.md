# CRM data at scale — design

Status: approved 2026-11-30 · revised the same day for 10,000 people and for caching · revised 2026-12-01: Insights counts through a Function, and the daily digests are removed

## Why

`crm.store` `refresh()` loads every record on the first CRM page:

- organisation units, people and projects
- every quote version
- every touchpoint, action and level-history entry

It loads them all again on any CRM page once the data is over 60 seconds old. Every list, roll-up, reminder and Insights figure is then computed in the browser over those full arrays. That is fine for sample data. At thousands of touchpoints it means megabytes per reload, slower CRM pages, and costs that grow with history for ever.

The aim is a v1 that scales to 10,000 people and years of history, with as much flexibility and as little overhead as possible. Cloud Functions are acceptable where they earn their place. Reads should come from the browser's cache wherever the data can't have changed.

## Goals

- A page view reads a bounded number of documents, however much history exists.
- A returning visit reads only what changed since the last one.
- Lists, filters, roll-ups, reminders, Insights and search keep today's behaviour, except where listed under _Behaviour changes_.
- Derived values (last touched, influenced, revenue, counts) stay correct whoever writes: two tabs, retries, seeds, a future import.
- One way to do each thing: one paging model for activity data, one sync model for reference data, and one owner for every derived field.
- Everything runs on the local emulators through `npm run dev`.

## Non-goals (v1)

- A search engine over touchpoint notes. Scan-based search stays, and a proper index can come later.
- Enforcing role permissions in `firestore.rules`. Today any signed-in user can read and write everything; that gap exists already and is a separate project.
- Scheduled jobs, email digests and notifications. The Functions setup makes these easy to add later.
- Server-side people search. 10,000 people stay fully loaded in the browser; somewhere past 25,000 a server-side directory would be needed.
- The delivery side (Projects, Resourcing and quotes pages), which loads its own data. Its writes to `projects` and `clients` do have to stamp `syncAt` (§2).

## Anti-goals

- A save that waits on a Function. Writes stay direct client batches.
- Any screen reading a whole activity collection again (touchpoints, actions, level history or quote versions).
- Re-downloading reference data the browser already holds.
- Paid external services such as Algolia or Redis. They add cost and friction for open-source adopters.
- Company-specific values in code. Region, database id and plan belong in deploy config.

## Scale target

| Data               | Design target                    | Tier                                         |
| ------------------ | -------------------------------- | -------------------------------------------- |
| Organisation units | 3,000                            | Reference (fully loaded, cached)             |
| People             | 10,000                           | Reference                                    |
| Projects           | 3,000                            | Reference                                    |
| Touchpoints        | 150,000+ (30,000 or more a year) | Activity (on demand)                         |
| Actions            | 150,000+                         | Activity                                     |
| Level history      | 50,000+                          | Activity                                     |
| Quote versions     | unbounded                        | Activity (CRM reads a derived field instead) |

## Approaches considered

- **A. Keep loading everything, with listeners and a persistent cache.** Cheapest to build. It fails the growth goal: the first load, memory use and listener size grow for ever.
- **B. Direct client queries only, no Functions.** No new infrastructure, but derived values would be recomputed by whichever client writes, using extra queries. That breaks with concurrent writers. Firestore's query limits would also make the Touchpoints and Actions filters either lossy or download-heavy.
- **C. Functions as the read API for everything.** Maximum control, but it gives up live updates and the offline cache, adds start-up delay to every page, and needs caching and permissions rebuilt everywhere.
- **D. Hybrid (chosen).**
  - Reference data stays fully loaded. It lives in the browser's persistent cache and is topped up with only the documents that changed.
  - Activity data is fetched on demand.
  - Functions own the derived fields through triggers.
  - Functions also serve the reads Firestore can't do well in the browser: the filtered Touchpoints and Actions lists, and the Insights figures.

**Revision for 10,000 people.** Plain listeners (the first version of D) re-read every reference document whenever a browser comes back after more than 30 minutes away: Firestore bills a listener that was disconnected that long as a new query. At 10,000 people that is about 16,000 reads each time someone opens the app. Delta sync (§1) cuts it to the documents that changed. Custom-field usage moved to `count()` queries.

**Revision of 2026-12-01: Insights.** The 10,000-people revision replaced an Insights callable that read every touchpoint in the range with daily digest documents, one per day per kind, kept up to date by triggers. Phase 1 built those digests. They are now replaced by a callable that **counts** instead of reading (§6). Firestore's `count()` costs one read per 1,000 matching entries, so a year of Insights costs a few hundred reads without any extra documents. The figures come straight from the source records, so there's no second copy to keep in step. The digest triggers, documents and rebuild stages are removed in phase 5.

## Design

### 1. Two tiers of data

**Reference tier: cached and delta-synced.**

- Covers `clients` (organisation units), `stakeholders` and `projects`. Config lists keep their existing loading.
- Firestore's persistent cache is turned on: IndexedDB, shared across tabs, with no size limit so nothing is evicted.
- Every write to these collections stamps `syncAt`, the server's commit time (§2).
- **First visit on a device:** one full read of each collection, which fills the cache.
- **Every later visit:**
  1. Load the collection from the local cache.
  2. Ask the server only for documents whose `syncAt` is later than the newest one held, less a five-minute overlap.
  3. Keep that query open as a listener for the rest of the session, so other people's changes arrive live.
- **Integrity check:** after catching up, compare the cached count with a server `count()` (about one read per 1,000 documents). They can only differ when documents were deleted outside the app, or the cache lost some. Either way, re-read that collection in full.
- **Linked pages before the cache is filled:** a person or organisation page opened on a new device fetches that one record with `getDoc` and shows it straight away, while the full load carries on in the background.
- `ensureLoaded()` resolves once the cached copy is in memory. The 60-second reload goes away, and so does `invalidate()`.
- The store holds these arrays without deep reactivity, as frozen objects with id lookups, so 10,000 people stay cheap to filter and render.
- Signing out clears the local cache.

**Activity tier: on demand.**

- Covers `engagements` (touchpoints), `actions`, `levelHistory` and quote `versions`.
- Never loaded whole. Reached only through paged direct queries, `count()` queries, or the callables (§5, §6).

### 2. Derived and stamped fields

**Ownership rule.**

- Values worked out from the document itself are set by the client when it writes (for example `action.open`).
- Values worked out from _other_ documents belong to trigger Functions only; the client never writes them.

| Field                                                              | Meaning                                                                                                                                                                                                                                                                                            | Replaces                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `syncAt` on `clients`, `stakeholders`, `projects`                  | Server commit time of the last change. Every writer sets it with `serverTimestamp()`, delivery-side writes and triggers included. A trigger stamps any change that arrived without it (a console edit, an old code path).                                                                          | The 60-second full reload                                  |
| `engagement.scopeIds`                                              | Every unit the touchpoint counts towards: its own unit and its people's units (archived people included, so history stays put when someone is archived), plus all their ancestors                                                                                                                  | `descendantIdsOf` scans in touchpoint filters and roll-ups |
| `engagement.unitIds`                                               | The same without ancestors, for "this unit only"                                                                                                                                                                                                                                                   | `scope.has(e.clientId)`                                    |
| `engagement.hasOpenActions`                                        | It has at least one open action                                                                                                                                                                                                                                                                    | The Touchpoints "Open actions" filter's action scan        |
| `engagement.answeredFieldIds` / `multiValuedFieldIds` (client-set) | Custom fields with an answer, and those with more than one                                                                                                                                                                                                                                         | Scanning every touchpoint in `fieldUsage`                  |
| `action.open` (client-set)                                         | `!completedAt`, because Firestore can't query a missing field                                                                                                                                                                                                                                      | Status filtering in memory                                 |
| `action.scopeIds` / `action.unitIds`                               | As for touchpoints: the action's unit and its people's units                                                                                                                                                                                                                                       | The `personUnit` scope check in `filterActions`            |
| `action.touchpointSubject`                                         | Its touchpoint's subject                                                                                                                                                                                                                                                                           | `engagementLookup` in `ActionListItem` and action search   |
| `stakeholder.lastTouchpointAt` / `nextStepDueAt`                   | Exist today but are computed by the client (`refreshActivity`); now owned by a trigger                                                                                                                                                                                                             | `refreshActivity` in `utils/crmWrites.ts`                  |
| `stakeholder.firstTouchpointAt` / `firstMeetingAt`                 | First touchpoint, and first one whose type counts as a meeting                                                                                                                                                                                                                                     | The full history scan in `medianDaysToFirstMeeting`        |
| `client.lastTouchpointAt`                                          | Latest touchpoint whose `unitIds` include the unit. The sub-unit-inclusive value is the browser's max over descendants.                                                                                                                                                                            | Touchpoint scans in `countsByUnit` and `computeOrgRollup`  |
| `project.influenced`                                               | The result of `isInfluenced`                                                                                                                                                                                                                                                                       | `isInfluenced(p, engagements)` in six consumers            |
| `project.approvedRevenue`                                          | `calculateApprovedProjectBudget` over its quote versions                                                                                                                                                                                                                                           | `crm.store` loading every quote version                    |
| `engagement.fieldValueKeys`                                        | Its answer to every reportable custom field, as `fieldId:value` tokens, with `fieldId:` when it has none. The answer is its people's answers, or failing that its unit's, the same as `activityByField` today. One array lets a single index serve every field, including fields admins add later. | Scanning touchpoints in `activityByField`                  |
| `action.completedOnTime` (client-set)                              | It was completed on or before its due date, because a query can't compare two fields                                                                                                                                                                                                               | Comparing dates in `computeKpis`                           |
| `levelHistory.direction` (client-set)                              | `up`, `down` or `set` (a first rating), written with the entry                                                                                                                                                                                                                                     | Comparing `from` and `to` in `levelMovement`               |

**Removed in the 2026-12-01 revision:** the `crmDigests/{kind}_{YYYY-MM-DD}` documents, the triggers' digest writes, and the rebuild's digest stages. Phase 1 built them; phase 5 deletes them.

### 3. Trigger Functions

Every trigger works the same way:

- **Work out what's affected, then recompute it.** Each trigger finds the affected people, units, projects and touchpoints, then calls idempotent `recompute*` helpers. These read the source data and write only when a value actually changes.
- **Safe to run more than once.** Firestore can deliver a trigger event more than once and out of order. Recomputing from source keeps the result correct, and a backfill is the same recompute run over everything.
- **No loops.** Triggers ignore events where only derived or stamped fields changed, so their own writes don't set them off again.
- **Big jobs run in chunks.** Anything that could touch more than a few hundred documents writes a job document instead. `onJobWritten` processes about 400 documents per run, saves its cursor and progress on the job, and carries on until done. This works on the emulator with nothing extra.

| Function                                 | Fires on                                                           | Recomputes                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onTouchpointWritten`                    | `engagements/{id}`                                                 | <ul><li>Its `scopeIds`, `unitIds` and `fieldValueKeys`</li><li>Activity fields on its people, before and after the change</li><li>`lastTouchpointAt` on its units, before and after</li><li>`influenced` on its people's projects</li><li>`touchpointSubject` on its actions, if the subject changed</li></ul>                                       |
| `onActionWritten`                        | `actions/{id}`                                                     | <ul><li>Its `scopeIds`, `unitIds` and `touchpointSubject`</li><li>`nextStepDueAt` on its people</li><li>`hasOpenActions` on its touchpoint, before and after</li></ul>                                                                                                                                                                               |
| `onStakeholderWritten`                   | `stakeholders/{id}`                                                | <ul><li>Stamps `syncAt` if the writer missed it</li><li>When `clientId` changes: a job that restamps the scope fields and `fieldValueKeys` on their touchpoints and actions, and `lastTouchpointAt` on the units involved</li><li>When their custom-field answers change: a job that restamps `fieldValueKeys` on their touchpoints</li></ul>        |
| `onUnitWritten`                          | `clients/{id}`                                                     | <ul><li>Stamps `syncAt` if missed</li><li>When `parentId` changes: a job that restamps the touchpoints and actions whose `scopeIds` include the unit</li><li>When its custom-field answers change: a job that restamps `fieldValueKeys` on the touchpoints whose `scopeIds` include the unit, because inherited answers flow down the tree</li></ul> |
| `onCustomFieldWritten`                   | `configurations/master/customFields/{id}`                          | A job that restamps `fieldValueKeys` on every touchpoint, when a field that applies to people or organisations is added, removed, or has its inheritance changed. Rare.                                                                                                                                                                              |
| `onProjectWritten`                       | `projects/{id}`                                                    | <ul><li>Stamps `syncAt` if missed</li><li>When `involvedAt` or `stakeholderIds` changes: `influenced`</li></ul>                                                                                                                                                                                                                                      |
| `onQuoteVersionWritten`                  | Quote `versions` documents                                         | `approvedRevenue` on the project                                                                                                                                                                                                                                                                                                                     |
| `onTouchpointTypesWritten`               | The touchpoint types config list, when "counts as meeting" changes | A job that recomputes `firstMeetingAt` for every person. Rare.                                                                                                                                                                                                                                                                                       |
| `onJobWritten`                           | `crmJobs/{id}`                                                     | Runs the next chunk of a job                                                                                                                                                                                                                                                                                                                         |
| `backfillDerived` (callable, admin only) | —                                                                  | Starts a job that recomputes everything, including the client-set fields that older records lack (`open`, `completedOnTime`, `direction`, answer ids). Run once after deploy and whenever a repair is needed.                                                                                                                                        |
| `crmInsights` (callable)                 | —                                                                  | Returns the activity figures for Insights (§6)                                                                                                                                                                                                                                                                                                       |

The recompute logic lives in pure modules under `src/utils/`, unit-tested with Vitest. Functions import them, so the server and the browser share one definition of "in scope", "overdue" and "influenced". Each trigger stays a thin wrapper that works out what's affected and calls those modules, so most of the logic is tested without the emulator.

### 4. How each screen reads

| Screen                                               | How it reads                                                                                                                                                                                                                                                                                                                                           | Function? |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| App start and sidebar badge                          | Reference data from the cache plus delta sync. Reminders: a listener on actions where `ownerId == me`, `open == true` and `dueDate < today`, plus inactive people from the reference data.                                                                                                                                                             | No        |
| Person page                                          | Timeline: `stakeholderIds array-contains id`, newest first, `limit(5)` with a cursor, and a total from `count()`. Actions for the touchpoints shown: `touchpointId in [page ids]`.                                                                                                                                                                     | No        |
| Organisation page                                    | <ul><li>**Timeline:** the same query, on `scopeIds` (or `unitIds` with "Include sub-units" off).</li><li>**Touchpoints in the period:** `count()` on scope plus the date range.</li><li>**Overdue next steps:** `count()` on actions by scope, `open` and `dueDate < today`.</li><li>**Everything else:** reference data and derived fields.</li></ul> | No        |
| Organisations list, coverage                         | Reference data plus `client.lastTouchpointAt`                                                                                                                                                                                                                                                                                                          | No        |
| Projects inside the CRM (pipeline table and filters) | `project.influenced` and `project.approvedRevenue`                                                                                                                                                                                                                                                                                                     | No        |
| Touchpoint view and edit                             | `getDoc` by id through the activity cache, which every loaded page fills; its actions by `touchpointId`                                                                                                                                                                                                                                                | No        |
| Touchpoints list                                     | `queryTouchpoints`                                                                                                                                                                                                                                                                                                                                     | Callable  |
| Actions list                                         | `queryActions`. The "mine open" and "mine overdue" counts use `count()`.                                                                                                                                                                                                                                                                               | Callable  |
| Insights                                             | `crmInsights` for the activity figures (§6), reference data for the rest, and open overdue actions by direct query                                                                                                                                                                                                                                     | Callable  |
| Custom field admin (usage before a change)           | Reference records in memory, plus two `count()` queries on touchpoints by `answeredFieldIds` and `multiValuedFieldIds`                                                                                                                                                                                                                                 | No        |
| Quick search                                         | Unchanged: it only searches reference data                                                                                                                                                                                                                                                                                                             | No        |

### 5. List callables (`queryTouchpoints`, `queryActions`)

**Input**

- The page's existing filter object (`TouchpointFilters` or `ActionFilters`).
- `pageSize`, `cursor`, and `today` as the browser's date key.
- For action search only: for each search word, the ids of people whose names contain it (at most 200 per word), worked out in the browser. Action search matches people's names today; this keeps that without the server loading people.

**Query**

- The Function builds the most selective query Firestore allows:
  - the scope through `scopeIds` or `unitIds` with `array-contains`
  - the date range
  - equality filters such as `open`, `ownerId` and `typeId` where an index allows
- Sort order: touchpoints newest first; actions by due date ascending, and done actions by `completedAt` descending.
- It reads in batches and applies the remaining filters with the same predicate the browser uses today, moved into shared utils. It stops when the page is full, the results run out, or a scan cap is reached (about 5,000 documents; the builder tunes this).
- The server needs no reference data: scope comes from the stamped `scopeIds`, and name matches arrive as ids.

**Output**

- `{ items, nextCursor?, total?, truncated }`
- `total` is present only when every filter was part of the query, which makes a `count()` cheap.
- `truncated` means the cap was hit. The UI then says to narrow the filters or dates to see older matches.

**Permissions:** each call checks the page's permission with the shared helper in §10.

### 6. Insights through a counting Function (`crmInsights`)

Every figure is exact and comes straight from the source records. Nothing is precomputed apart from the stored fields in §2.

**What stays in the browser:** everything Insights works out from reference data, which costs no reads:

- relationship spread and the relationship map
- the pipeline summary and pipeline by field
- people by field and top organisations
- influenced projects and value influenced
- median days to first meeting, from the `first*` fields
- active people and relationships

**What the callable returns:** the activity figures. It takes the Insights filters, the range `{ start, end }` resolved by the browser, and `today`. When people filters are set, the browser also sends the ids of the matching people, because it already holds them.

**No people filter (all data, or one unit's subtree).** Each figure is a `count()`. A unit scope narrows it with `scopeIds array-contains` on touchpoints and actions, and with `subjectId in` the unit's people on level history, in chunks of 30 that are summed. Each entry has one subject, so nothing is counted twice.

| Figure                    | Count                                                                   |
| ------------------------- | ----------------------------------------------------------------------- |
| Touchpoints in the period | Date range                                                              |
| By type                   | One count per type. Untyped is the total minus the typed counts.        |
| Introductions             | Types that count as introductions                                       |
| By staff member           | One count per staff member, using `internalAttendeeIds array-contains`  |
| By custom field           | One count per value, plus "none", using `fieldValueKeys array-contains` |
| Next-step completion      | Actions due in the range, and those with `completedOnTime`              |
| Level movement            | Relationship-level entries in the range, `up` and `down`                |

Firestore allows one `array-contains` per query. So under a unit scope, the staff and custom-field breakdowns can't also filter on `scopeIds`. For those two the Function reads the scope's touchpoints in the range instead, which is bounded by the size of the unit.

**People filters set** (owner, relationship level, sector, people's custom fields). Counts can't avoid counting twice a touchpoint that involves several matching people. So the Function reads the matching people's touchpoints, actions and level history in the range with `stakeholderIds array-contains-any` (chunks of 30, de-duplicated by id). It then runs the existing pure functions over them. This is exact; the cost grows with how broad the filter is.

**Elsewhere on the page:**

- The overdue list is a direct query on open actions due before today, filtered to the scope in the browser and capped at 100 rows with a total.
- The browser keeps each result in memory for the session, keyed by filters and range. It refreshes after 5 minutes, or when this browser saves.

**Cost:** about 100–300 reads to show a year with no people filter, roughly one read per count query plus one per 1,000 matches. A narrow people filter, such as one person's relationships, reads only those people's activity in the range. A broad one costs close to reading the whole range. There are no extra writes on save.

### 7. Paging UI

- Activity lists page with cursors. They show Previous and Next, plus "Showing 26–50 of 312" when the total is known, or "Showing 26–50" when it isn't.
- `AppPagination` gains a cursor mode rather than a new control being added.
- The page number leaves the URL for activity lists; their filters stay in it.
- Reference lists (People, Organisations, Projects) keep numbered pages.
- Pickers that list people or units show at most 50 matches at a time, so a 10,000-person list never renders whole.

### 8. Writes

- Writes stay client batches through `commitCrmWriteSet`, which now also stamps `syncAt` on reference documents.
- The planners no longer need every touchpoint and action, only the previous version of the document and the touchpoint's own actions (a query by `touchpointId`).
- `refreshActivity` goes, and so does the people-activity part of `CrmWriteSet.stakeholders`.
- After a save, the browser patches its loaded pages and caches straight away. Derived fields on people, units and projects follow a second or two later through the delta listeners.
- The client still writes level-history entries: they are records, not derived values.

### 9. Caching

The rule throughout: don't ask the server for anything the browser already holds and that can't have changed.

**In the browser**

| What                                         | Where it's kept                                                         | When it's read again from the server                                                                                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Units, people, projects                      | Firestore's persistent cache (IndexedDB, unlimited, shared across tabs) | Only documents changed since the last visit, then live changes while the app is open                                                                                  |
| Insights results                             | Memory, for the session, keyed by filters and range                     | After 5 minutes, or when this browser saves                                                                                                                           |
| Person and organisation timelines and counts | Memory, for the session                                                 | When the person's or unit's `syncAt` moves (a new touchpoint updates their derived fields, so this signal costs nothing), when this browser saves, or after 5 minutes |
| Touchpoints and Actions list results         | Memory, for the session, keyed by filters and cursor                    | After 5 minutes, or when this browser saves                                                                                                                           |
| Touchpoints by id                            | Memory, filled by every page that loads one                             | With the list or timeline that loaded it                                                                                                                              |
| Reminders                                    | A live listener on the person's own open overdue actions                | Live; a few documents                                                                                                                                                 |

For organisations the timeline key uses the newest `syncAt` across the unit, its sub-units and their people, which the browser already holds.

**On the server**

- The derived fields are the server-side cache: worked out once, at write time, and read like any other field.
- Callables keep no reference data and no shared state.

**Read budget** at 50 staff, 10,000 people, 3,000 units and 3,000 projects, with about 250 saves a day:

| Moment                                  | Plain listeners                                  | This design                                                                                   |
| --------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Opening the app on a device used before | about 16,000 reads, if away more than 30 minutes | about 20 for the integrity counts, plus whatever changed since the last visit                 |
| First visit on a new device             | about 16,000                                     | about 16,000, once (roughly 20–30 MB)                                                         |
| Someone else saves a touchpoint         | each changed document, once per open tab         | the same                                                                                      |
| Person or organisation page             | —                                                | about 7 reads; 0 when revisited and nothing changed                                           |
| Insights for a year                     | 30,000+ touchpoint reads per view (first design) | about 100–300 per view without a people filter; a people filter reads those people's activity |

That comes to roughly 60,000 reads a day, against Firestore's free allowance of 50,000 a day: about 2 million reads a month, a few hundred thousand of them billable at Firestore's per-100,000 rate. Live updates to other open tabs are the largest share.

### 10. Security

- Callables require sign-in and re-check role permissions, because the Admin SDK bypasses the security rules.
- The check is a pure helper extracted from `auth.store` `hasAccess`, so the browser and the server share one implementation.
- The rules themselves don't change in v1. A follow-up should enforce roles in the rules and block client writes to derived fields and jobs.

### 11. Platform and local development

- **A `functions/` package:** TypeScript on the Node 24 runtime (supported until 2028; the repo's `firebase-tools` 15 supports it), 2nd-gen Functions and `firebase-admin`. It is bundled so it can import `src/utils` and `src/types` through the `@/` alias.
- **Deploy-time config:** region and Firestore database id come from deploy parameters or env, not code. The app uses a named database (`firestoreDatabaseId`), so triggers and the Admin SDK must target it explicitly; the emulator uses the default database.
- **`firebase.json`:** a `functions` section, the Functions emulator port, and a new `firestore.indexes.json` with the composite indexes, including those the Insights counts need.
- **`npm run dev`:** also builds Functions in watch mode and starts the Functions emulator. The browser calls `connectFunctionsEmulator` when `usingEmulators` is true.
- **Seeds:** in the emulator, the triggers derive the fields for seeded data. Existing live data needs one `backfillDerived` run, which also stamps `syncAt` on every reference document.
- **Docs:** a deploy section in the README covering the Blaze plan requirement, `firebase deploy --only functions,firestore:indexes`, and the one-off backfill.

### 12. Behaviour changes (decided while designing; open to correction)

1. **Wider organisation timeline.** The organisation page's touchpoint history, and the scope filter on the Touchpoints list, will also include touchpoints that involve the unit's people but were logged against another unit. This matches what the roll-ups, Insights and the Actions scope filter already count. Today the history uses only the touchpoint's own unit.
2. **Previous and Next on activity lists.** The total is shown only when it is cheap to count.
3. **Text search on the Touchpoints and Actions lists scans newest first, up to a cap.** Very old matches may need a date range to find.
4. **Short delay on derived values.** Last-touched dates, influenced flags and revenue update a second or two after a save.
5. **Lists you return to within 5 minutes show what they showed before,** unless you saved something in between. Someone else's edit to an older touchpoint can take up to 5 minutes to appear there.

### 13. Rollout (each phase can ship on its own)

1. **Foundation** (done). Functions, derived and stamped fields, digests, jobs, triggers and backfill. Consumers switch to the derived fields while full data is still loaded, so they can be checked against today's computations.
2. **Cached reference data** (done). Persistent cache, delta sync and the integrity check; the CRM stops loading quote versions.
3. **Direct queries.** Person and organisation pages, roll-up counts, touchpoint view and reminders move to direct queries with the cursor pager and the activity cache.
4. **List callables.** The Touchpoints and Actions lists move to their callables.
5. **Insights.**
   - Insights moves to the `crmInsights` counting Function. This adds `fieldValueKeys`, `completedOnTime` and `direction`, and their restamp jobs.
   - The digest documents, triggers and rebuild stages from phase 1 are removed.
   - Custom field usage moves to `count()`.
6. **Clean-up.** Remove the `engagements`, `actions` and `levelHistory` arrays from `crm.store`, and add a guard (a test or lint rule) so nothing reads a whole activity collection again.

### 14. Code that reads activity data today

`views/crm/{StakeholderDetailView,OrganisationDetailView,TouchpointsView,ActionsView}.vue`, `views/ProjectsView.vue`, `components/crm/{touchpoints/TouchpointTimeline,touchpoints/TouchpointLogModal,actions/TouchpointActions,actions/ActionListItem,pipeline/PipelineTable}.vue`, `composables/{useTouchpointList,useActionList,useActionForm,useTouchpointForm,useTouchpointView,useCrmInsights,useCrmRollupData,useCrmReminders,useCustomFieldAdmin,useProjects,useProjectRelationships,useOrganisationDetail}.ts`, `utils/{orgRollups,insights,pipeline,pipelineFilters,touchpointFilters,actionFilters,reminders,crmWrites}.ts`, `services/{crm.service,firebase.service}.ts`, `stores/crm.store.ts`.

The user's uncommitted UI work in `ActionListItem.vue` and `ProjectDetailView.vue` must be committed before the later phases touch those files. Both currently fail the pre-commit lint hook.

### 15. Left to the builder

- The composite index list
- Batch sizes, the job chunk size and the scan cap
- The bundler for `functions/`
- The exact store and service split. Domain stores per `AGENTS.md`, for example the reference data in `crm.store` and activity queries in a `crmActivity` service with composables.
- Function names and regions
- The emulator script wiring
- How the phase 1 checks against today's computations are run

### 16. Risks

- **First visit on a new device.** About 16,000 reads and 20–30 MB at the target scale, once per browser. If that proves slow, the heavy person fields (playbook, role history, links) can move to a details document read on the person page.
- **Reading 10,000 people from the local cache.** Firestore's IndexedDB cache may take a second or more to return a whole collection. The app can show the CRM as soon as the first collection is in. If it is still slow, the store can keep its own IndexedDB snapshot instead.
- **Live fan-out.** Each save changes a few reference documents, and every open browser reads each change once. This is the largest share of the read budget. It grows with staff numbers, not with history. It could roughly halve if the listener paused while the CRM tab is in the background and caught up on return. That isn't decided.
- **Broad people filters on Insights.** A filter that matches most people reads close to every touchpoint in the range (§6). If that proves common, more figures can move to counts.
- **Restamping answers.** Changing a large organisation's custom-field answer restamps `fieldValueKeys` on the touchpoints in its tree, as a chunked job. A breakdown by that field is slightly stale until the job finishes.
- **Large restamps.** Moving a large unit under a new parent can restamp thousands of documents. It runs as a chunked job; this is rare.
- **Failed triggers.** A failed trigger leaves derived values stale. Retries stay on, the recompute is idempotent, and `backfillDerived` repairs anything left over.
- **Missed `syncAt` stamps.** A writer that forgets `syncAt` is caught by the stamping triggers, a second or two later. A direct console edit that sets an old `syncAt` by hand would be missed until the next integrity check finds a count mismatch, or never if the count matches; the backfill restamps everything.
- **Start-up delay.** The first callable call after a quiet spell can take a second or two to start. Keeping instances warm (`minInstances`) is possible later, at a cost.
- **Paid plan for adopters.** Open-source adopters need the Blaze plan. This goes in the README.
- **Bulk seeds.** Seeding the emulator fires a trigger for every seeded document. If that proves slow, seeding can skip the triggers and run `backfillDerived` once instead.
