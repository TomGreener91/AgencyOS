# Testing

Last reviewed: 2026-12-07

What we test, how, and where the tests live. The aim is confidence to ship on every merge to `main`, with tests that are fast, deterministic and cheap to maintain.

## Strategy

```
           ▲  few     End-to-end: key journeys in a real browser (planned)
           │          Component: shared primitives' behaviour and accessibility (planned)
           │          API + database: routes, access rules, queries against real migrations
           ▼  many    Unit: pure logic in src/utils, stores, services, config
```

- **Test behaviour, not implementation.** Assert on inputs and outputs a user or caller can see.
- **Push logic down to pure functions** in `src/utils/` and `functions/src/db/`, where it is cheap to test thoroughly.
- **Every bug fix adds a test that fails without the fix.**
- **Every access rule has a negative test** (the wrong caller gets 401/403).
- **No network, no shared state, no real clock.** Inject dates; use fixtures; each test starts clean.

## The suites today

| Suite                  | Command                                    | Runner / environment                                             | Lives in                                        |
| ---------------------- | ------------------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------- |
| App unit tests         | `npm test` (`npm run test:watch` to watch) | Vitest, Node environment                                         | `src/**/*.test.ts`, next to the code (48 files) |
| Scale guard            | part of `npm test`                         | Vitest, scans source                                             | `src/guards/noWholeActivityReads.test.ts`       |
| API and database tests | `npm --prefix functions run test:db`       | Vitest + PGlite (in-memory Postgres, real migrations)            | `functions/test/db/*.test.ts` (22 files)        |
| Functions type check   | `npm --prefix functions run typecheck`     | `tsc --noEmit`                                                   | —                                               |
| Migration checks       | CI only                                    | `drizzle-kit check`, schema-drift and destructive-SQL checks     | `.github/workflows/checks.yml`                  |
| Static checks          | `npm run lint`                             | ESLint (incl. accessibility rules), Stylelint, Prettier, vue-tsc | —                                               |
| Query performance      | `npm --prefix functions run db:check`      | Times list, activity and Insights queries on a real database     | `functions/src/db/checkCli.ts`                  |

## CI

`.github/workflows/checks.yml` runs on every pull request and before every deploy (it needs no secrets). Nothing is migrated or deployed unless every step passes:

1. `npm ci` for the app and `functions/`.
2. App tests: `npm test`.
3. Functions type check: `npm --prefix functions run typecheck`.
4. Functions database tests: `npm --prefix functions run test:db`, which applies every migration to PGlite.
5. Migration history: `drizzle-kit check` finds clashing migration files.
6. Schema drift: `drizzle-kit generate` must write nothing; otherwise `functions/src/db/schema.ts` changed without a committed migration.
7. Destructive migrations: a migration matching `DROP (TABLE|COLUMN|SCHEMA|TYPE)`, `TRUNCATE`, `DELETE FROM`, `RENAME (COLUMN|TO)` or `SET DATA TYPE` fails unless it contains `-- destructive-ok: <reason>`.

Locally, Husky runs lint-staged (ESLint, Stylelint, Prettier on staged files) on commit and commitlint on the message.

## Writing tests

### Unit (app)

- Name the file after the module: `cardStatus.ts` → `cardStatus.test.ts`.
- `describe` the unit, `it` states the behaviour in plain words: `it('marks a person overdue when the last touchpoint is older than their cadence')`.
- Use shared fixtures from `src/test/` (`crmFixtures.ts`, `insightsFixture.ts`) rather than building large objects inline.
- Pass "today" in as an argument; never depend on the machine's clock or time zone.

### API and database

- Start each test from `freshDb()` (`functions/test/db/pglite.ts`), which applies every migration to an in-memory Postgres.
- Call routes through `handleApiRequest` with a fake token verifier, so authorisation runs exactly as in production.
- For each new route, cover: success, invalid body (400), signed out (401), missing permission (403), and conflicts (409) where relevant.
- For list and report queries, check paging, filters and counts; use `explain.ts` to catch sequential scans on large tables.

### What needs a test

| Change                     | Minimum                                                                       |
| -------------------------- | ----------------------------------------------------------------------------- |
| New or changed util / rule | Unit tests for normal, boundary and empty inputs                              |
| New API route              | API test incl. a 403 case                                                     |
| Schema change              | Database test that reads and writes the new column or table                   |
| Bug fix                    | A regression test that fails before the fix                                   |
| New shared UI primitive    | Manual keyboard and screen-reader pass (automated once component tests exist) |

## Accessibility and visual checks

Until automated, every UI change gets the manual checks in [Accessibility](ACCESSIBILITY.md#testing): axe or Lighthouse scan, keyboard pass, 200 % zoom.

## Coverage

No coverage threshold is enforced. Use coverage to find untested logic, not as a target: aim for near-complete coverage of `src/utils/` and the API's access and write paths.

## Gaps and next steps

| Gap                                     | Proposed next step                                                                                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No component tests for Vue components   | Add `@vue/test-utils` with a DOM environment (happy-dom) for `src/components/shared/`, starting with selects, modal and pagination.                               |
| No automated accessibility tests        | Run `axe-core` (e.g. `vitest-axe`) in those component tests; zero serious or critical violations.                                                                 |
| No end-to-end tests                     | Playwright against `npm run dev:local` for a handful of journeys: sign in, log a touchpoint, edit a person, Insights loads. Include `@axe-core/playwright` scans. |
| `npm run lint` is not part of CI checks | Add a lint step to `checks.yml` so formatting, accessibility lint rules and app type checks gate merges.                                                          |
| No coverage report                      | Add `vitest --coverage` in CI as information only.                                                                                                                |
