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

On a fresh emulator, the first sign-in with a seeded staff account (for example a debug account) loads the seed in `src/data/` into the Firestore emulator. The CRM's records (organisations, people, touchpoints, actions, their configuration and projects) live in Postgres: `npm run db:seed` in `functions/` loads them, and the dev overlay's **Hard Reset DB** wipes the local emulator, reloads it and reseeds Postgres too (through `POST /dev/seed`, which answers 404 outside the emulator). It is disabled when the app is connected to the live project, and the overlay shows which one you are on.

### Tests

`npm run test` runs the Vitest unit tests for the pure logic in `src/utils/` and the seed integrity checks in `src/data/`. The API's tests run separately: `npm run test:db` in `functions/` (see below).

### Cloud Functions and Postgres

The CRM runs on Postgres behind one Function, `api`, in `functions/`. The browser never talks to the database: it calls the API with its Firebase sign-in token, and the API checks the caller's staff record and permissions in Postgres before each query. Derived values (activity dates, `influenced`, `approvedRevenue`, open actions) are computed when the API reads, never stored. Deploying it needs the Firebase **Blaze** plan. The design is in `docs/superpowers/specs/2026-12-01-postgres-migration-design.md`, the tables in `docs/postgres-data-model.md` and the routes in `docs/crm-data-reference.md`.

1. Install the dependencies once: `npm --prefix functions install`.
2. Create `functions/.env.local` (git-ignored) with `DATABASE_URL=<a Postgres connection string>`. Any Postgres works; development uses a hosted Supabase project. The Functions emulator loads this file, and so do the `db:` commands below. Never commit it.
3. In `functions/`, create the tables with `npm run db:migrate`.
4. In `functions/`, fill them with the sample data with `npm run db:seed` (it empties every table first).

These scripts are in `functions/package.json`, so run them in `functions/` or with `npm --prefix functions run <script>`:

| Command               | What it does                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:generate` | Writes a new migration in `functions/db/migrations/` after a change to `functions/src/db/schema.ts`.                               |
| `npm run db:migrate`  | Applies pending migrations to `DATABASE_URL`.                                                                                      |
| `npm run db:seed`     | Replaces the data in `DATABASE_URL` with the sample data from `src/data/`.                                                         |
| `npm run db:check`    | Times the CRM's list, activity, Insights and loader queries against `DATABASE_URL`, to confirm they are fast on the real database. |
| `npm run test:db`     | Runs the Functions tests in `functions/test/db/` against PGlite, an in-memory Postgres. They need no database or emulator.         |

For a deploy, put `FUNCTIONS_REGION` (the region the Function deploys to, default `us-central1`) and `DATABASE_URL` in `functions/.env.<projectId>` (git-ignored; `functions/.env.example` lists the names). The deployed Function reads `DATABASE_URL` from its environment. Set `VITE_FUNCTIONS_REGION` in the web app's `.env` to the same region as `FUNCTIONS_REGION`.

Deploy with `firebase deploy --only functions,firestore`. Delete the retired Firestore triggers and callables (`onTouchpointWritten`, `onActionWritten`, `onPersonWritten`, `onUnitWritten`, `onProjectWritten`, `onQuoteVersionWritten`, `onTouchpointTypeWritten`, `onCustomFieldWritten`, `onBackgroundJobWritten`, `queryTouchpoints`, `queryActions`, `crmInsights`, `backfillDerived`) if the deploy offers to, and accept deleting the retired CRM indexes.

## CRM

The CRM tracks relationships through two linked records:

- **Organisations** — a nestable tree of any depth (group → company → division → department → team). Internal (your own group) and external organisations are set at the top level and inherited below. Each unit has its own level of relationship and importance. People, projects and touchpoints can sit at any level, and totals roll up the tree.
- **People** — each belongs to one organisation unit, has a primary owner and secondary owners, a contact frequency, a required **level of relationship** and **level of importance** (0–5), a playbook, connections and links. Every level change is recorded. Moving someone keeps their history.

Around them: **touchpoints** (log from the sidebar or any person/organisation page, with any number of actions; click one to read it or add an update), **actions** (their own records, with an Actions tab for My actions and All actions), the **pipeline** (projects from Lead to won or lost with the people they came from and "influenced" and single-thread flags, filtered on the Projects page and edited from each project's "Where it came from" card), and **Insights** in four sub-pages: Overview, Relationships (level spread and movement, influence map of importance × relationship, relationship cover), Activity (by team member, type and any reportable custom field) and Pipeline.

For a diagram of every Postgres table and what it holds, see [docs/postgres-data-model.md](docs/postgres-data-model.md). For what Firestore still holds, see [docs/firestore-data-model.md](docs/firestore-data-model.md). For how CRM data is stored, read and written, and the access each API route needs, see [docs/crm-data-reference.md](docs/crm-data-reference.md). Touchpoints and actions are never loaded whole: screens read paged queries and counts from the API, and `src/guards/noWholeActivityReads.test.ts` fails the tests if a whole read comes back.

### Configuring it for your organisation

Nothing company-specific is hard-coded. In **Admin**:

- **Fields → System fields** — tags and tag groups (icon, colour and optional alert; names up to 20 characters), touchpoint types, relationship and importance level names (six fixed values each) and playbook sections. Their values are editable; the fields always exist.
- **Fields → Custom fields** — add your own (pick one or pick any), apply them to people, organisations, projects or touchpoints, and choose whether each is required, a filter, shown on cards, reported in Insights, or inherited down the organisation tree. Market, Archetype, Leadership level and Procurement route ship as examples.

The Fields tab needs the `manage_config` admin permission. CRM behaviour settings (such as inactive after 60 days) are fixed defaults for now.
