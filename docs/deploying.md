# Deploying

Every push to `main` runs `.github/workflows/deploy.yml`. For each environment a repo turns on, it
runs the tests, applies pending database migrations, then deploys Hosting and Functions to that
environment's Firebase project. Production waits for UAT when both are on.

## Turn an environment on

1. **Firebase project** (one per environment), on the Blaze plan, with Authentication >
   Email/Password enabled and a web app added (Project settings > Your apps).
2. **Service account key**: Google Cloud console > IAM > Service accounts > create one with
   Firebase Hosting Admin, Cloud Functions Admin, Cloud Run Admin, Artifact Registry Administrator,
   Cloud Build Editor and Service Account User. Create a JSON key. If a first deploy reports a missing
   permission, add the role it names.
3. **GitHub environment**: repo Settings > Environments > New environment, named `uat` or
   `production`. For production, add yourself under Required reviewers so each deploy waits for
   approval.
4. **Environment variables** (from the web app's config):

   | Variable                            | Example                                |
   | ----------------------------------- | -------------------------------------- |
   | `VITE_FIREBASE_API_KEY`             | `AIza...`                              |
   | `VITE_FIREBASE_AUTH_DOMAIN`         | `my-project.firebaseapp.com`           |
   | `VITE_FIREBASE_PROJECT_ID`          | `my-project`                           |
   | `VITE_FIREBASE_STORAGE_BUCKET`      | `my-project.firebasestorage.app`       |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | `1234567890`                           |
   | `VITE_FIREBASE_APP_ID`              | `1:1234567890:web:abc`                 |
   | `FUNCTIONS_REGION`                  | `europe-west2` (default `us-central1`) |
   | `ALLOW_DEBUG_LOGINS`                | `true` on UAT only                     |

5. **Environment secrets**:

   | Secret                     | Value                                                         |
   | -------------------------- | ------------------------------------------------------------- |
   | `FIREBASE_SERVICE_ACCOUNT` | the whole JSON key file                                       |
   | `DATABASE_URL`             | the Supabase session pooler URL (port 5432)                   |
   | `DEBUG_ACCOUNT_PASSWORD`   | UAT only; it is built into the page, so never a real password |

6. **Repository variable** (Settings > Secrets and variables > Actions > Variables):
   `DEPLOY_UAT=true` and/or `DEPLOY_PRODUCTION=true`.

A new database starts empty: the workflow migrates it, but seed sample data yourself with
`npm run db:seed:prod -- --confirm-empty` from `functions/` (UAT only).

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

Then set up its `uat` and `production` environments as above. To take new releases:

```sh
git pull upstream main
git push
```

The push deploys UAT, then production once approved.
