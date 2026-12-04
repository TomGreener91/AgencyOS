# Deploying

The branch decides where a push goes. `.github/workflows/deploy.yml` runs the tests, applies pending
database migrations, then deploys Hosting and Functions to that environment's Firebase project:

| Push to | Deploys the GitHub environment |
| ------- | ------------------------------ |
| `main`  | `production`                   |
| `uat`   | `uat`                          |

A repo with no `uat` branch never deploys UAT. Pushes to any other branch deploy nothing.

## Turn an environment on

1. **Firebase project** (one per environment), on the Blaze plan, with Authentication >
   Email/Password enabled and a web app added (Project settings > Your apps).
2. **Service account key**: Google Cloud console > IAM > Service accounts > create one with
   Firebase Hosting Admin, Cloud Functions Admin, Cloud Run Admin, Artifact Registry Administrator,
   Cloud Build Editor and Service Account User. Create a JSON key. If a first deploy reports a missing
   permission, add the role it names.
3. **GitHub environment**: repo Settings > Environments > New environment, named `uat` or
   `production`. Under Deployment branches, allow only the matching branch (`main` for
   production, `uat` for UAT). For production, add yourself under Required reviewers so each deploy
   waits for approval.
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

A new database starts empty: the workflow migrates it, but sample data you load yourself, from
`functions/`, with that database's URL set for the one command:

```powershell
$env:DATABASE_URL = '<that database URL>'; npm run db:seed -- --confirm-empty; Remove-Item Env:DATABASE_URL
```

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
