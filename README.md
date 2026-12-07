# AgencyOS

AgencyOS is an operating system for a creative agency: a CRM for the organisations and people you work with, a pipeline of projects and quotes, and the staff, leave, rates and settings behind them. It is built to be configured, not forked: company-specific values live in **Admin**, so one codebase can run for any agency.

**Stack:** Vue 3, Vite, Tailwind CSS 4 and Pinia in the browser; Firebase Auth, Hosting and Storage; one Firebase Function (`api`) in front of Postgres (Supabase), using Drizzle.

The documents in `docs/` are the single source of truth for the project. Update them in the same commit as the change they describe.

| Read this                                      | For                                                                                      |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [docs/PRD.md](docs/PRD.md)                     | What AgencyOS does and for whom: user stories, feature catalogue, roadmap, known issues  |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)   | How it fits together, every API route and its access, data flow, environments, deploying |
| [docs/DATABASE.md](docs/DATABASE.md)           | Every table and column, access matrix, read and write paths, schema changes              |
| [docs/SECURITY.md](docs/SECURITY.md)           | OWASP Top 10 mapping, rules for every change, known gaps                                 |
| [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) | WCAG 2.2 AA target, component contracts, contrast, testing                               |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Tokens, semantic classes, every shared component, patterns                               |
| [docs/CODE_STYLE.md](docs/CODE_STYLE.md)       | Conventions, naming, errors, logging, commits, definition of done                        |
| [docs/TESTING.md](docs/TESTING.md)             | Test strategy, suites, CI checks                                                         |
| [docs/AGENTS.md](docs/AGENTS.md)               | How agents and contributors work through a change and keep these docs current            |

## Getting started

**Prerequisites:** Node.js 24, Java 21+ (for the Firebase emulators) and a Postgres database for development (a free Supabase project works).

1. Install dependencies: `npm install` and `npm --prefix functions install`.
2. Copy `.env.example` to `.env`, the only local settings file, and set `DATABASE_URL` to your development database.
3. In `functions/`, create the tables and load the sample data: `npm run db:migrate`, then `npm run db:seed`.
4. Optionally set `VITE_DEBUG_ACCOUNT_PASSWORD` in `.env` to any value, for one-click sign-in as the sample staff.
5. Run `npm run dev` and open the URL it prints.

To check the UI quickly without steps 2–4, Java or a database, run `npm run dev:local` (see [Local API](#local-api-no-emulators)).

### Local Firebase emulators

`npm run dev` starts the Firebase Auth, Functions and Storage emulators for a demo project (`demo-agencyos`) and runs the app against them, so local work never reads or writes live data. It builds the `functions/` package first (installing its dependencies if they are missing) and rebuilds it on change while the emulators run. The emulator UI is at http://127.0.0.1:4000. Data is kept between runs in `.firebase-emulator-data/` (git-ignored); delete that folder to start from scratch.

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Emulators plus the app (the default for local work)       |
| `npm run emulators` | Emulators only, e.g. to run the app from another terminal |
| `npm run dev:local` | The app against the local API, no emulators (see below)   |

The emulator ports live in `firebase.json`. The Storage emulator enforces `storage.rules` for uploads.

There is no command that runs local code against a deployed project. To try changes on real services, deploy them to UAT; to try local API code on UAT data, run `npm run dev` with the UAT `DATABASE_URL` set in the shell for that run.

### Local API (no emulators)

`npm run dev:local` runs the real API routes (`functions/src/local/localApi.ts`) on a plain Node server over PGlite, an in-memory Postgres, and the app against it. At every start it applies the migrations and loads the sample data, and everything is gone when it stops, so it needs no Java, emulators, Supabase or `.env`. Sign in by picking a sample staff member on the login screen; there is no password. The API code is not rebuilt on change: restart the command to pick up a change in `functions/`.

It does not run Firebase Auth or Storage, so email, Google and password sign-in and file uploads do not work. The API port is 5005; set `LOCAL_API_PORT` to change it.

### Debug accounts

The login screen can show one-click debug accounts for the seeded staff. They appear in dev builds when `VITE_DEBUG_ACCOUNT_PASSWORD` is set in `.env` (see `.env.example`). The same password is used by the dev overlay's "provision auth users" action, and against the emulators a debug account is created on its first click.

For UAT on sample data, a deployed build also shows them when `VITE_ALLOW_DEBUG_LOGINS=true` is set on its GitHub environment (`ALLOW_DEBUG_LOGINS`, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#8-environments-and-deployment)), and each deploy creates their sign-ins, as the deployed project does not allow sign-up from the page. With it off, each deploy disables those sign-ins. The password is then in the public bundle, so anyone with the URL can sign in as an admin. Turn it off, and replace the sample data, before real data goes into the production database.

### Sample data

Sample data lives in Postgres only. On a fresh machine run `npm run db:migrate` and then `npm run db:seed` in `functions/` first (the app refuses you until Postgres has your staff record), and, once you are signed in, the dev overlay's **Hard Reset DB** wipes and reseeds every table through `POST /dev/seed` (the only reseed path; it answers 404 outside the emulator and `npm run dev:local`). Seeding refuses a database that has staff but was not loaded with the sample data (it has no `sample_data` row), so pointing `DATABASE_URL` at a real database cannot wipe it; `npm run db:seed -- --confirm-empty` overrides that, for example once on a development database seeded before this check existed. The overlay shows which backend you are on.

### Tests

`npm run test` runs the Vitest unit tests for the pure logic in `src/utils/` and the seed integrity checks in `src/data/`. The API's tests run separately: `npm run test:db` in `functions/` (see below).

### Cloud Functions and Postgres

The CRM runs on Postgres behind one Function, `api`, in `functions/`. The browser never talks to the database: it calls the API with its Firebase sign-in token, and the API checks the caller's staff record and permissions in Postgres before each query. Derived values (activity dates, `influenced`, `approvedRevenue`, open actions) are computed when the API reads, never stored. Deploying it needs the Firebase **Blaze** plan. Every table is in `docs/DATABASE.md` and every route, with the access it needs, in `docs/ARCHITECTURE.md`.

1. Install the dependencies once: `npm --prefix functions install`.
2. Set `DATABASE_URL` in the root `.env` (git-ignored) to a Postgres connection string. Any Postgres works; development uses a hosted Supabase project. `npm run dev` hands it to the emulated API, and the `db:` commands below read it. Never commit it.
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

| Environment | Web app and Functions           | Database         | Settings live in                    |
| ----------- | ------------------------------- | ---------------- | ----------------------------------- |
| Development | Local emulators (`npm run dev`) | Your dev project | `.env` (the only local file)        |
| UAT         | Firebase, deployed from `uat`   | UAT project      | The `uat` GitHub environment        |
| Production  | Firebase, deployed from `main`  | Prod project     | The `production` GitHub environment |

Pushing to `main` or `uat` runs the checks, migrates and deploys that environment; pull requests run the same checks: see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#8-environments-and-deployment), which also covers running a private company copy; changing the database safely is in [docs/DATABASE.md](docs/DATABASE.md#9-changing-the-schema). Deploy only that way, not with `firebase deploy` from your machine. Change a deployed database only through migrations; browse it in the Supabase Table Editor.

To run a `db:` script against another database on purpose, set `DATABASE_URL` in the shell for that one command; a shell value wins over `.env`, and `db:seed` then refuses unless you add `--confirm-empty`.

Firebase Auth authorises the Hosting domains (`<projectId>.web.app`, `<projectId>.firebaseapp.com`) by default; add any custom domain under Authentication → Settings.

Delete the retired Firestore triggers and callables (`onTouchpointWritten`, `onActionWritten`, `onPersonWritten`, `onUnitWritten`, `onProjectWritten`, `onQuoteVersionWritten`, `onTouchpointTypeWritten`, `onCustomFieldWritten`, `onBackgroundJobWritten`, `queryTouchpoints`, `queryActions`, `crmInsights`, `backfillDerived`) if the deploy offers to. The app no longer uses Firestore, so the project's Firestore database, rules and indexes can be removed.

## CRM

The CRM tracks relationships through two linked records:

- **Organisations** — a nestable tree of any depth (group → company → division → department → team). Internal (your own group) and external organisations are set at the top level and inherited below. Each unit has its own level of relationship and importance. People, projects and touchpoints can sit at any level, and totals roll up the tree.
- **People** — each belongs to one organisation unit, has a primary owner and secondary owners, a contact frequency, a required **level of relationship** and **level of importance** (0–5), a playbook, connections and links. Moving someone keeps their history.

Around them: **touchpoints** (log from the sidebar or any person/organisation page, with any number of actions; click one to read it or add an update), **actions** (their own records, with an Actions tab for My actions and All actions), the **pipeline** (projects from Lead to won or lost with the people they came from, required, and a single-thread flag, filtered on the Projects page and edited in each project's details), and **Insights** in five sub-pages: Overview (engagement and most engaged), Relationships (level spread, influence map of importance × relationship, relationship cover), Activity (by team member, type and any reportable custom field), Actions (open, overdue, due soon, on time) and Pipeline (being pursued, new, won, win rate, top organisations and people).

Every Postgres table and how CRM data is read and written are in [docs/DATABASE.md](docs/DATABASE.md); every route and the access it needs, and how the app loads and caches CRM data, are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Touchpoints and actions are never loaded whole: screens read paged queries and counts from the API, and `src/guards/noWholeActivityReads.test.ts` fails the tests if a whole read comes back.

### Configuring it for your organisation

Nothing company-specific is hard-coded. In **Admin**:

- **Fields → System fields** — tags and tag groups (icon, colour and optional alert; names up to 20 characters), touchpoint types, relationship and importance level names (six fixed values each) and playbook sections. Their values are editable; the fields always exist.
- **Fields → Custom fields** — add your own (pick one or pick any), apply them to people, organisations, projects or touchpoints, and choose whether each is required, a filter, shown on cards, reported in Insights, or inherited down the organisation tree. Market, Archetype and Leadership level ship as examples.

The Fields tab needs the `manage_config` admin permission. CRM behaviour settings (such as inactive after 60 days) are fixed defaults for now.
