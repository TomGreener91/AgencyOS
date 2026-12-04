# AgencyOS

AgencyOS is an operating system for a creative agency: a CRM for the organisations and people you work with, a pipeline of projects and quotes, and the staff, leave, rates and settings behind them. It is built to be configured, not forked: company-specific values live in **Admin**, so one codebase can run for any agency.

**Stack:** Vue 3, Vite, Tailwind CSS 4 and Pinia in the browser; Firebase Auth, Hosting and Storage; one Firebase Function (`api`) in front of Postgres (Supabase), using Drizzle.

| Read this                                                  | For                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| [docs/features.md](docs/features.md)                       | What is built, what is next                            |
| [docs/deploying.md](docs/deploying.md)                     | Setting up an environment, auto-deploy, a company copy |
| [docs/postgres-data-model.md](docs/postgres-data-model.md) | Every table and where new data belongs                 |
| [docs/api-reference.md](docs/api-reference.md)             | Every API route and the access it needs                |
| [docs/ui-components.md](docs/ui-components.md)             | The shared UI components                               |

## Getting started

**Prerequisites:** Node.js 24, Java 21+ (for the Firebase emulators) and a Postgres database for development (a free Supabase project works).

1. Install dependencies: `npm install` and `npm --prefix functions install`.
2. Copy `functions/.env.example` to `functions/.env.local` and set `DATABASE_URL` to your development database.
3. In `functions/`, create the tables and load the sample data: `npm run db:migrate`, then `npm run db:seed`.
4. Copy `.env.example` to `.env`. Set `VITE_DEBUG_ACCOUNT_PASSWORD` to any value to get one-click sign-in as the sample staff.
5. Run `npm run dev` and open the URL it prints.

### Local Firebase emulators

`npm run dev` starts the Firebase Auth, Functions and Storage emulators for a demo project (`demo-agencyos`) and runs the app against them, so local work never reads or writes live data. It builds the `functions/` package first (installing its dependencies if they are missing) and rebuilds it on change while the emulators run. The emulator UI is at http://127.0.0.1:4000. Data is kept between runs in `.firebase-emulator-data/` (git-ignored); delete that folder to start from scratch.

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Emulators plus the app (the default for local work)       |
| `npm run emulators` | Emulators only, e.g. to run the app from another terminal |
| `npm run dev:live`  | The app against the live Firebase project. Use with care  |

The emulator ports live in `firebase.json`. The Storage emulator enforces `storage.rules` for uploads.

### Debug accounts

The login screen can show one-click debug accounts for the seeded staff. They appear in dev builds when `VITE_DEBUG_ACCOUNT_PASSWORD` is set in `.env` (see `.env.example`). The same password is used by the dev overlay's "provision auth users" action.

For UAT on sample data, a deployed build also shows them when `VITE_ALLOW_DEBUG_LOGINS=true` is set at build time (in `.env.production`). The password is then in the public bundle, so anyone with the URL can sign in as an admin. Turn it off, and replace the sample data, before real data goes into the production database.

### Sample data

Sample data lives in Postgres only. On a fresh machine run `npm run db:migrate` and then `npm run db:seed` in `functions/` first (the app refuses you until Postgres has your staff record), and, once you are signed in, the dev overlay's **Hard Reset DB** wipes and reseeds every table through `POST /dev/seed` (the only reseed path; it answers 404 outside the emulator). The overlay is disabled when the app is connected to the live project, and shows which one you are on.

### Tests

`npm run test` runs the Vitest unit tests for the pure logic in `src/utils/` and the seed integrity checks in `src/data/`. The API's tests run separately: `npm run test:db` in `functions/` (see below).

### Cloud Functions and Postgres

The CRM runs on Postgres behind one Function, `api`, in `functions/`. The browser never talks to the database: it calls the API with its Firebase sign-in token, and the API checks the caller's staff record and permissions in Postgres before each query. Derived values (activity dates, `influenced`, `approvedRevenue`, open actions) are computed when the API reads, never stored. Deploying it needs the Firebase **Blaze** plan. The design is in `docs/superpowers/specs/2026-12-01-postgres-migration-design.md`, the tables in `docs/postgres-data-model.md`, the CRM routes in `docs/crm-data-reference.md` and every other route in `docs/api-reference.md`.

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

### Environments and deploying

Pushes to `main` deploy automatically once a repo sets up its environments: see [docs/deploying.md](docs/deploying.md), which also covers running a private company copy.

| Environment | Web app and Functions                        | Database              | `DATABASE_URL` lives in |
| ----------- | -------------------------------------------- | --------------------- | ----------------------- |
| Development | Local emulators (`npm run dev`)              | Supabase dev project  | `functions/.env.local`  |
| Production  | Firebase Hosting and Functions, live project | Supabase prod project | `functions/.env.prod`   |

Both files are git-ignored; `functions/.env.example` lists what goes in them (`DATABASE_URL`, and `FUNCTIONS_REGION` for production). The emulator runs as `demo-agencyos`, so it never loads the production file. Change the production database only through migrations; browse it in the Supabase Table Editor.

The `db:` scripts use the development database. Each has a `:prod` twin, run in `functions/`, that uses `functions/.env.prod` instead:

| Command                                   | What it does                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `npm run db:migrate:prod`                 | Applies pending migrations to production. Run it before each deploy that adds one. |
| `npm run db:seed:prod -- --confirm-empty` | Empties production and loads the sample data. Refused without the flag.            |
| `npm run db:check:prod`                   | Times the main queries against production.                                         |

`.firebaserc` (git-ignored, since each deployment has its own) maps the alias `prod` to the live Firebase project, so `firebase deploy --project prod` loads `functions/.env.prod`. Put `VITE_FUNCTIONS_REGION`, set to the same region as `FUNCTIONS_REGION`, in `.env.production` for the web build.

Deploy with `firebase deploy --project prod`. It builds the web app into `dist/` for Hosting and the Functions bundle, then deploys both; `--only hosting` or `--only functions` deploys one. Firebase Auth authorises the Hosting domains (`<projectId>.web.app`, `<projectId>.firebaseapp.com`) by default; add any custom domain under Authentication → Settings.

Delete the retired Firestore triggers and callables (`onTouchpointWritten`, `onActionWritten`, `onPersonWritten`, `onUnitWritten`, `onProjectWritten`, `onQuoteVersionWritten`, `onTouchpointTypeWritten`, `onCustomFieldWritten`, `onBackgroundJobWritten`, `queryTouchpoints`, `queryActions`, `crmInsights`, `backfillDerived`) if the deploy offers to. The app no longer uses Firestore, so the project's Firestore database, rules and indexes can be removed.

## CRM

The CRM tracks relationships through two linked records:

- **Organisations** — a nestable tree of any depth (group → company → division → department → team). Internal (your own group) and external organisations are set at the top level and inherited below. Each unit has its own level of relationship and importance. People, projects and touchpoints can sit at any level, and totals roll up the tree.
- **People** — each belongs to one organisation unit, has a primary owner and secondary owners, a contact frequency, a required **level of relationship** and **level of importance** (0–5), a playbook, connections and links. Moving someone keeps their history.

Around them: **touchpoints** (log from the sidebar or any person/organisation page, with any number of actions; click one to read it or add an update), **actions** (their own records, with an Actions tab for My actions and All actions), the **pipeline** (projects from Lead to won or lost with the people they came from and "influenced" and single-thread flags, filtered on the Projects page and edited from each project's "Where it came from" card), and **Insights** in four sub-pages: Overview, Relationships (level spread and movement, influence map of importance × relationship, relationship cover), Activity (by team member, type and any reportable custom field) and Pipeline.

For a diagram of every Postgres table and what it holds, see [docs/postgres-data-model.md](docs/postgres-data-model.md). For every other route, its body and the access it needs, see [docs/api-reference.md](docs/api-reference.md). For how CRM data is stored, read and written, and the access each API route needs, see [docs/crm-data-reference.md](docs/crm-data-reference.md). Touchpoints and actions are never loaded whole: screens read paged queries and counts from the API, and `src/guards/noWholeActivityReads.test.ts` fails the tests if a whole read comes back.

### Configuring it for your organisation

Nothing company-specific is hard-coded. In **Admin**:

- **Fields → System fields** — tags and tag groups (icon, colour and optional alert; names up to 20 characters), touchpoint types, relationship and importance level names (six fixed values each) and playbook sections. Their values are editable; the fields always exist.
- **Fields → Custom fields** — add your own (pick one or pick any), apply them to people, organisations, projects or touchpoints, and choose whether each is required, a filter, shown on cards, reported in Insights, or inherited down the organisation tree. Market, Archetype, Leadership level and Procurement route ship as examples.

The Fields tab needs the `manage_config` admin permission. CRM behaviour settings (such as inactive after 60 days) are fixed defaults for now.
