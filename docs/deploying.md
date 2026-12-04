# Deploying

The branch decides where a push goes. `.github/workflows/deploy.yml` runs the checks, applies pending
database migrations, then deploys Hosting, Functions and the Storage rules (`storage.rules`) to that
environment's Firebase project:

| Push to | Deploys the GitHub environment |
| ------- | ------------------------------ |
| `main`  | `production`                   |
| `uat`   | `uat`                          |

A repo with no `uat` branch never deploys UAT. Pushes to any other branch deploy nothing.

## Checks

`.github/workflows/checks.yml` runs on every pull request and before every deploy. Nothing is migrated
or deployed unless all of them pass:

- the app tests (`npm test`), the Functions type check and the Functions database tests, which apply
  every migration to an in-memory Postgres;
- `drizzle-kit check`, which finds migration files that clash;
- a schema check: it runs `db:generate` and fails if that writes a file, which means
  `functions/src/db/schema.ts` changed without a migration being committed;
- a destructive check: it fails on a migration that drops or renames a table, column or type,
  changes a column's type, or deletes rows, unless the file has a line
  `-- destructive-ok: <reason>`.

## Changing the database

Every database, from your development one to production, is built from the numbered files in
`functions/db/migrations/`. A deploy applies only the ones that database has not had yet. It never
resets tables or reloads data.

1. Change `functions/src/db/schema.ts`.
2. In `functions/`, run `npm run db:generate`, read the new `.sql` file, then run `npm run db:migrate`
   to apply it to your development database.
3. Commit the schema change and the new files in `db/migrations/` together.

A deploy migrates the database before it deploys the new Functions, so for a moment the old code
runs against the new tables. Adding tables or columns is safe. To remove or rename one, ship it over
two releases: first code that no longer uses it, then the migration that drops it, marked
`-- destructive-ok:`.

## Turn an environment on

1. **Firebase project** (one per environment), on the Blaze plan, with Authentication >
   Email/Password enabled and a web app added (Project settings > Your apps). Under Authentication >
   Settings > User actions, turn **Enable create (sign-up) off**. This is required: the API links a
   new sign-in to the staff member with the same email, so only admins may create accounts: from the
   Staff page (Add Staff Member, which the API creates with the Admin SDK) or in the Firebase console.
   Google sign-in is unaffected. The API runs as the project's default compute service account; if
   adding a staff member reports that Firebase Auth refused the sign-in, give that account Firebase
   Authentication Admin. Set up Storage too (Storage > Get started, in
   production mode, in the `FUNCTIONS_REGION` region): staff photos are kept there, and the deploy
   fails if the project has no Storage bucket for its rules.
2. **Google Cloud APIs**: the deploy cannot turn APIs on, so in Google Cloud console > APIs &
   Services > Enable APIs, turn on Cloud Functions, Cloud Run Admin, Cloud Build, Artifact Registry,
   Eventarc and Firebase Extensions, or run:

   ```powershell
   gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com eventarc.googleapis.com firebaseextensions.googleapis.com --project <project-id>
   ```

   A deploy that stops with `Permissions denied enabling <api>` names one still off.

   **Service account key**: Google Cloud console > IAM > Service accounts > create one with these
   roles, then create a JSON key:

   | Role                             | Needed for                                               |
   | -------------------------------- | -------------------------------------------------------- |
   | Firebase Hosting Admin           | the app                                                  |
   | Firebase Rules Admin             | the Storage rules                                        |
   | Cloud Storage for Firebase Admin | finding the Storage bucket the rules apply to            |
   | Cloud Functions Admin            | the API Function                                         |
   | Cloud Run Admin                  | the API Function                                         |
   | Artifact Registry Administrator  | the API Function                                         |
   | Cloud Build Editor               | the API Function                                         |
   | Service Account User             | the API Function                                         |
   | Firebase Authentication Admin    | enabling or disabling the debug sign-ins on every deploy |

   If a deploy reports a missing permission (`auth/insufficient-permission`, `403`), add the role it
   names and re-run the failed job.

3. **GitHub environment**: repo Settings > Environments > New environment, named `uat` or
   `production`. Under Deployment branches, allow only the matching branch (`main` for
   production, `uat` for UAT). For production, add yourself under Required reviewers so each deploy
   waits for approval.
4. **Environment variables** (from the web app's config):

   | Variable                            | Example                                                          |
   | ----------------------------------- | ---------------------------------------------------------------- |
   | `VITE_FIREBASE_API_KEY`             | `AIza...`                                                        |
   | `VITE_FIREBASE_AUTH_DOMAIN`         | `my-project.firebaseapp.com`                                     |
   | `VITE_FIREBASE_PROJECT_ID`          | `my-project`                                                     |
   | `VITE_FIREBASE_STORAGE_BUCKET`      | `my-project.firebasestorage.app`; the Storage rules deploy to it |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | `1234567890`                                                     |
   | `VITE_FIREBASE_APP_ID`              | `1:1234567890:web:abc`                                           |
   | `FUNCTIONS_REGION`                  | `europe-west2` (default `us-central1`)                           |
   | `ALLOW_DEBUG_LOGINS`                | `true` on UAT only (see below)                                   |

5. **Environment secrets**:

   | Secret                     | Value                                                         |
   | -------------------------- | ------------------------------------------------------------- |
   | `FIREBASE_SERVICE_ACCOUNT` | the whole JSON key file                                       |
   | `DATABASE_URL`             | the Supabase session pooler URL (port 5432)                   |
   | `DEBUG_ACCOUNT_PASSWORD`   | UAT only; it is built into the page, so never a real password |

   With `ALLOW_DEBUG_LOGINS` set to `true`, the login page shows one-click sign-ins for the sample
   staff, and every deploy creates their Firebase Auth accounts with `DEBUG_ACCOUNT_PASSWORD`
   (`npm run auth:debug-users` in `functions/`), resetting existing ones to it and enabling them. The
   deploy stops if the secret is missing. With it off, every deploy disables those sign-ins (they are
   kept, so turning it back on restores them). It never changes the database: the staff rows stay.
   They are admin accounts on sample data, so turn it off before real data goes in.

A new database starts empty: the next deploy creates its tables, but sample data you load yourself.
Run these in PowerShell from `functions/`, with that database's URL set for the one command.
`db:migrate` creates the tables (only adding; safe to repeat), so you need not wait for a deploy;
`db:seed` then **empties every table** and loads the sample data, all in one transaction:

```powershell
$env:DATABASE_URL = '<that database URL>'; npm run db:migrate; npm run db:seed -- --confirm-empty; Remove-Item Env:DATABASE_URL
```

To reseed a database that already has data, run the same command: `--confirm-empty` is what lets
it wipe a database not loaded with the sample data, so check the URL first. Staff come back without
a linked sign-in, and each links again by email at its next sign-in.

## A private company copy

GitHub forks of a public repo cannot be private, so the company copy is a separate private repo
that tracks this one as `upstream` and is never edited directly:

```sh
git clone https://github.com/TomGreener91/AgencyOS.git cd-agencyOS
cd cd-agencyOS
git remote rename origin upstream
git remote add origin https://github.com/<org>/cd-agencyOS.git
git push -u origin main
```

Then set up its `uat` and `production` environments as above, and create the `uat` branch once:
`git checkout -b uat` then `git push -u origin uat`.

To take a new release, bring it into `uat` first, then promote it to `main`:

```sh
git checkout uat
git pull upstream main
git push              # deploys UAT
git checkout main
git merge --ff-only uat
git push              # deploys production, once approved
```
