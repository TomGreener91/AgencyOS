<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/e030b735-5075-4b5e-8641-85d18e014451

## Run Locally

**Prerequisites:** Node.js and Java 21+ (for the Firebase emulators)

1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

### Local Firebase emulators

`npm run dev` starts the Firebase Auth, Firestore, Functions and Storage emulators for a demo project (`demo-agencyos`) and runs the app against them, so local work never reads or writes live data. It builds the `functions/` package first (installing its dependencies if they are missing) and rebuilds it on change while the emulators run. The emulator UI is at http://127.0.0.1:4000. Data is kept between runs in `.firebase-emulator-data/` (git-ignored); delete that folder to start from scratch.

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Emulators plus the app (the default for local work)       |
| `npm run emulators` | Emulators only, e.g. to run the app from another terminal |
| `npm run dev:live`  | The app against the live Firebase project. Use with care  |

The emulator ports live in `firebase.json`. The emulators enforce the same `firestore.rules` as the live project, and `storage.rules` for uploads.

### Debug accounts (local development only)

The login screen can show one-click debug accounts for the seeded staff. They only appear in dev builds, and only when `VITE_DEBUG_ACCOUNT_PASSWORD` is set in `.env` (see `.env.example`). The same password is used by the dev overlay's "provision auth users" action. Never set this variable for a deployed environment.

### Sample data

On a fresh emulator, the first sign-in with a seeded staff account (for example a debug account) loads the seed in `src/data/` (fictional organisations, people, touchpoints, actions, projects and CRM configuration). The dev overlay's **Hard Reset DB** wipes the local emulator and reloads it. It is disabled when the app is connected to the live project, and the overlay shows which one you are on.

### Tests

`npm run test` runs the Vitest unit tests for the pure logic in `src/utils/` and the seed integrity checks in `src/data/`.

### Cloud Functions

The CRM's derived values (activity dates, scope fields, `influenced`, `approvedRevenue`) are kept by Cloud Functions in `functions/`. Deploying them needs the Firebase **Blaze** plan.

- Install the dependencies once: `npm --prefix functions install`.
- `npm run test:functions` runs the Functions tests in `functions/test/` against a throwaway Firestore emulator (project `demo-agencyos-test`). It uses `firebase.test.json`, whose ports differ from the dev ones, so it can run while `npm run dev` is up.
- Create `functions/.env.<projectId>` (git-ignored; template in `functions/.env.example`) with `CRM_DATABASE_ID` and `FUNCTIONS_REGION`:
  - `CRM_DATABASE_ID` must equal `firestoreDatabaseId` in `firebase-applet-config.json`. If it's left at `(default)`, the triggers never fire, and Rebuild fails with "Only admins…" because its staff lookup reads an empty database.
  - `FUNCTIONS_REGION` must be the database's location. For a multi-region database, use `us-central1` for `nam5` and `europe-west1` for `eur3`.
- Set `VITE_FUNCTIONS_REGION` in the web app's `.env` to the same region.

**Deploying, in this order:**

1. **Remove old digests.** If phase 1 was deployed, delete the `crmDigests` collection.
2. **Deploy Functions and indexes** with `firebase deploy --only functions,firestore:indexes`. It may offer to delete indexes that aren't in `firestore.indexes.json`. Answer no unless you know they're unused.
3. **Wait for the indexes.** Wait until every index shows as Enabled in the Firebase console. While indexes build, the recomputes fail with `FAILED_PRECONDITION`. Triggers retry, but jobs don't, so a Rebuild started early ends `failed`. Re-run it once the indexes are ready.
4. **Deploy the web app,** and ask users to reload. Tabs on the old build keep writing, and an old full project update turns `syncAt` into a map. The triggers and Rebuild repair that, but only a reload stops it.
5. **Run Admin › Maintenance › Rebuild straight away,** so records written before the Functions existed get their derived fields. It's a one-off cost: Rebuild stamps `syncAt` on nearly every organisation unit, person and project, so each open tab re-downloads all three collections once. The new build also reads each collection in full once per browser, because caches filled before it have no completeness marker. Run it when few people are online.
6. **Smoke check.** Edit a person and confirm their `syncAt` moves in the Firestore console. Then log a touchpoint for them and confirm `lastTouchpointAt` appears on the stored person a few seconds later. Only the triggers write it, so this shows they fire on the right database.
7. Check the Functions logs for missing-index errors from the Rebuild.

**Until Rebuild finishes:**

- Influenced flags, revenue and the first-meeting median are blank. Revenue fills in last.
- `nextStepDueAt` can be wrong, because older actions have no `open` flag until Rebuild's action stage runs.
- A Rebuild killed by the 540-second Function timeout stays `running` for ever. Start a new one.

## CRM

The CRM tracks relationships through two linked records:

- **Organisations** — a nestable tree of any depth (group → company → division → department → team). Internal (your own group) and external organisations are set at the top level and inherited below. Each unit has its own level of relationship and importance. People, projects and touchpoints can sit at any level, and totals roll up the tree.
- **People** — each belongs to one organisation unit, has a primary owner and secondary owners, a contact frequency, a required **level of relationship** and **level of importance** (0–5), a playbook, connections and links. Every level change is recorded. Moving someone keeps their history.

Around them: **touchpoints** (log from the sidebar or any person/organisation page, with any number of actions; click one to read it or add an update), **actions** (their own records, with an Actions tab for My actions and All actions), the **pipeline** (projects from Lead to won or lost with the people they came from and "influenced" and single-thread flags, filtered on the Projects page and edited from each project's "Where it came from" card), and **Insights** in four sub-pages: Overview, Relationships (level spread and movement, influence map of importance × relationship, relationship cover), Activity (by team member, type and any reportable custom field) and Pipeline.

For a diagram of every Firestore collection and what it holds, see [docs/firestore-data-model.md](docs/firestore-data-model.md). For how CRM data is stored, read and written, see [docs/crm-data-reference.md](docs/crm-data-reference.md). Touchpoints and actions are never loaded whole: screens read paged queries, counts and callables, and `src/guards/noWholeActivityReads.test.ts` fails the tests if a whole read comes back.

### Configuring it for your organisation

Nothing company-specific is hard-coded. In **Admin**:

- **Fields → System fields** — tags and tag groups (icon, colour and optional alert; names up to 20 characters), touchpoint types, relationship and importance level names (six fixed values each) and playbook sections. Their values are editable; the fields always exist.
- **Fields → Custom fields** — add your own (pick one or pick any), apply them to people, organisations, projects or touchpoints, and choose whether each is required, a filter, shown on cards, reported in Insights, or inherited down the organisation tree. Market, Archetype, Leadership level and Procurement route ship as examples.

The Fields tab needs the `manage_config` admin permission. CRM behaviour settings (such as inactive after 60 days) are fixed defaults for now.
