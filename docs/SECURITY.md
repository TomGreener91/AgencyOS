# Security

Last reviewed: 2026-12-23

AgencyOS holds personal data about the people an agency works with (names, roles, contact details, notes on conversations) and about its own staff (leave, rates, hardware). Treat every change as if it ships to production with real data in it.

## Standards we hold ourselves to

| Standard                                                                                    | How we use it                                                                                      |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [OWASP Top 10 (2025)](https://owasp.org/Top10/)                                             | The risk checklist for every feature and review. Each category is mapped to our controls below.    |
| [OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) | Target **Level 2** (apps holding personal data). Use its chapters when designing a new capability. |
| [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/)                             | The "how" for specific topics: CSP, authorisation, input validation, logging, secrets.             |
| UK GDPR / Data Protection Act 2018                                                          | Data minimisation, purpose limitation and the right to erasure for CRM records.                    |

## Trust boundaries

```
Browser (untrusted) ──Firebase ID token──▶ api Function (trusted) ──▶ Postgres (private)
        │                                      ▲
        └────────── Firebase Storage ──────────┘ (storage.rules)
```

- **The browser is untrusted.** Anything the browser checks (route guards, hidden buttons, `canAccess` in the router) is a convenience. The API decides.
- **The API is the only way to the data.** One HTTPS Function (`functions/src/api/`) verifies the caller's Firebase token, loads their staff record and permissions from Postgres, validates the body, then runs the query. The browser never holds a database credential.
- **Postgres is private.** `DATABASE_URL` lives only in `.env` (local) and GitHub environment secrets (deployed). Nothing prefixed `VITE_` may ever hold a secret: it is bundled into public JavaScript.

## OWASP Top 10 (2025) mapping

Status: ✅ in place · ⚠️ partial · ❌ gap (see [Known gaps](#known-gaps)).

| #   | Risk                                   | Our controls                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Status |
| --- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| A01 | Broken Access Control                  | Every route declares `access` (page + action pairs or `'staff'`); `authorise()` in `functions/src/api/access.ts` runs before any handler. The same `canAccess` rule runs in the router and API. Archived staff are refused. As a backstop, every table has row-level security with no policies, and each instance has Supabase's Data API off. Storage rules allow a signed-in user only to view profile photos and add new ones (JPEG, PNG or WebP, up to 2 MB). | ✅     |
| A02 | Security Misconfiguration              | CSP added at build (`@greener-games/vite-csp`). Hosting sets no security headers; `cors: true` accepts any origin; debug logins can be on in a deployed build.                                                                                                                                                                                                                                                                                                    | ⚠️     |
| A03 | Software Supply Chain Failures         | Lockfiles committed, `npm ci` in CI, `npm run deps:audit`, health-check grades production vulnerabilities. No automated dependency update or alerting configured in the repo.                                                                                                                                                                                                                                                                                     | ⚠️     |
| A04 | Cryptographic Failures                 | TLS everywhere (Firebase Hosting, Functions, Supabase). Passwords handled only by Firebase Auth. We never roll our own crypto or store secrets in Postgres.                                                                                                                                                                                                                                                                                                       | ✅     |
| A05 | Injection                              | All SQL through Drizzle's query builder or tagged `sql` templates (parameterised). Request bodies parsed by Zod schemas that strip unknown keys. `v-html` is unused but its lint rule is off. Saved links are not re-checked for safe schemes when shown.                                                                                                                                                                                                         | ⚠️     |
| A06 | Insecure Design                        | Derived values computed on read, never trusted from the client. Destructive migrations must be marked. Seeding refuses a database with real data. Threat-model new features with the checklist below.                                                                                                                                                                                                                                                             | ✅     |
| A07 | Authentication Failures                | Firebase Auth (Google, email/password); public sign-up disabled on deployed projects; staff sign-ins created by the Admin SDK. Token verified on every request. Staff matched by `authUid`, by email only until first claimed.                                                                                                                                                                                                                                    | ✅     |
| A08 | Software or Data Integrity Failures    | Deploys only from CI on `main`/`uat`; checks gate every deploy; migrations are the only way to change a deployed schema. GitHub Actions pinned to major tags, not SHAs.                                                                                                                                                                                                                                                                                           | ⚠️     |
| A09 | Security Logging and Alerting Failures | API logs method, path and duration per request; rejected tokens and failures logged with `firebase-functions` logger. No audit trail of who changed which record, and no alerting on spikes of 401/403.                                                                                                                                                                                                                                                           | ⚠️     |
| A10 | Mishandling of Exceptional Conditions  | One error handler in `handleApiRequest`: known errors map to 400/401/403/404/409 with safe messages; anything else returns a generic 500 and logs detail server-side only. The browser pairs failures with a toast or banner.                                                                                                                                                                                                                                     | ✅     |

## Rules for every change

### Access control

1. Every new API route sets `access` to the narrowest page + action pair that fits. Use `'staff'` only for data every signed-in staff member may see.
2. When the rule depends on the record (e.g. "owner or admin"), check it in the handler with `callerCan()` and throw `ApiError(403, …)`.
3. Never rely on the browser hiding a button. Add an API test in `functions/test/db/` that a caller without the permission gets 403.
4. Filter by the caller in the query, not after it. Never return rows and trim them in JavaScript.

### Input and output

1. Every write route has a Zod schema in `functions/src/api/schemas/`. Bound strings (`.max()`), arrays and numbers. Enums for closed sets.
2. Treat stored text as untrusted on the way out. Render with Vue's `{{ }}` interpolation; do not use `v-html`. URLs a user typed must be `https:` (or `mailto:`/`tel:` where intended) before they go in an `href`.
3. Error messages shown to users must not include stack traces, SQL, internal ids of other tenants or whether an email exists.

### Secrets and configuration

1. Secrets live in `.env` (git-ignored) locally and in GitHub environment secrets when deployed. Never commit one; never put one behind `VITE_`.
2. Firebase web config (`VITE_FIREBASE_*`) is public by design; protect data with Auth, the API and Storage rules, not by hiding it.
3. Company-specific values (domains, project ids) belong in configuration, not source. The CSP's `frame-src` currently hard-codes one Firebase project domain and must move to config.

### Dependencies

1. Add a dependency only when it earns its place; prefer the platform and existing packages.
2. Run `npm run deps:audit` before release; a high or critical production vulnerability blocks the release (health-check enforces this).
3. Review the package's maintenance, download count and install scripts before adding it.

### Data protection

1. Collect only what a feature needs. Ask "would we be comfortable showing this record to the person it describes?"
2. Hard deletes of personal data must be possible on request (right to erasure); "archive" alone is not erasure.
3. Sample data is fictional. Never copy production data to development or UAT.

## Feature threat-model checklist

Answer these in the PR description for any feature that adds a route, a table, an upload or a new kind of personal data:

- Who can call it, and what stops everyone else? Where is the test?
- What input does it take, and what is the Zod schema's upper bound?
- Does it store personal data? Is it needed, and how is it deleted?
- Could the response leak another record's data through ids, counts or errors?
- Does it render user-entered text or URLs? How is that escaped or checked?
- What is logged, and does the log avoid personal data and tokens?

## Known gaps

Ordered by risk. Each needs a decision and an owner before production carries real data.

| Gap                                                                                               | Risk                                                                                        | Proposed fix                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage.rules` cannot tell staff from other Firebase users.                                      | If sign-up were left on, a stranger could view a photo whose path they know, and add files. | A staff custom claim set by the API and checked in the rules; until then keep sign-up off.                                                                                                  |
| Debug logins can be enabled on a deployed build; the password ships in the bundle.                | Anyone with the URL signs in as an admin.                                                   | Already flagged: turn off and remove before go-live; consider failing the production deploy if `ALLOW_DEBUG_LOGINS` is true.                                                                |
| Hosting sends no security headers; the CSP is a `<meta>` tag, which cannot set `frame-ancestors`. | Clickjacking; MIME sniffing; referrer leakage.                                              | Add `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` in `firebase.json`. |
| The API allows any origin (`cors: true`).                                                         | Low (bearer tokens, no cookies), but widens the surface.                                    | Restrict to the environment's Hosting domains from config.                                                                                                                                  |
| No rate limiting or Firebase App Check on the API.                                                | Credential stuffing and scraping by any token holder.                                       | Enable App Check for Functions and Storage; add per-caller limits on expensive routes.                                                                                                      |
| No audit trail of record changes.                                                                 | Cannot answer "who changed or deleted this?"                                                | Append-only `audit_event` table written by the API for create/update/delete on CRM and staff records.                                                                                       |
| Saved links are not re-checked for safe schemes when shown.                                       | `javascript:` URL stored then clicked.                                                      | Validate scheme in the Zod schema and again at render.                                                                                                                                      |
| `vue/no-v-html` lint rule is off.                                                                 | A future `v-html` slips in unnoticed.                                                       | Turn it back on; allow a reviewed exception with an inline disable and a reason.                                                                                                            |
| `style-src 'unsafe-inline'` in the CSP.                                                           | Weakens CSS-injection protection.                                                           | Revisit once inline styles from libraries are understood; low priority.                                                                                                                     |
| No Dependabot / Renovate or secret scanning configured in the repo.                               | Vulnerable dependencies and leaked keys go unnoticed.                                       | Enable Dependabot alerts, secret scanning and push protection; consider CodeQL on PRs.                                                                                                      |
| GitHub Actions referenced by major tag (`@v4`).                                                   | A compromised tag runs in a job holding deploy secrets.                                     | Pin third-party actions to a commit SHA in the deploy workflow.                                                                                                                             |

## Reporting a vulnerability

Do not open a public issue. Email the maintainers privately (add the address here before open-source release) or use GitHub's private vulnerability reporting. Include steps to reproduce and the impact. We aim to acknowledge within 3 working days.

## Keeping this current

Update this file in the same PR as any change to authentication, `access.ts`, `storage.rules`, `firebase.json` headers, the CSP, secrets handling or a new kind of personal data. Move a gap out of [Known gaps](#known-gaps) when it is fixed, and update its row in the OWASP table.
