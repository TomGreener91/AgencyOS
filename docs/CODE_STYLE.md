# Code style

Last reviewed: 2026-12-18

How we write code in AgencyOS. Tools enforce most of it; this file covers what they can't and explains why. The short, always-loaded version for AI agents is in [`AGENTS.md`](../AGENTS.md); where the two differ, fix one so they match.

## Tooling (the source of truth for formatting)

| Tool                                             | Config                                                                     | Runs                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| Prettier (+ Tailwind class sorting)              | `.prettierrc.json` (single quotes, semicolons, trailing commas, width 100) | On commit via lint-staged; `npm run lint`            |
| ESLint (TS type-aware, Vue, vuejs-accessibility) | `eslint.config.js`                                                         | On commit, dev server overlay, `npm run lint`        |
| Stylelint                                        | `stylelint.config.js`                                                      | On commit, `npm run lint`                            |
| vue-tsc / tsc (strict)                           | `tsconfig.json`, `functions/tsconfig.json`                                 | `npm run lint:types`, CI (`typecheck` for Functions) |
| commitlint (conventional)                        | `commitlint.config.js`                                                     | `commit-msg` hook                                    |
| Health check                                     | `scripts/health-check.js`                                                  | `npm run health-check` (grade A–C passes)            |

Don't argue with the formatter; don't reformat code you aren't otherwise changing.

## General principles

- **Clarity over cleverness.** Code is read far more than written. Name things for what they mean in the product (`touchpoint`, `organisation`), matching the UI.
- **Small, focused units.** A function does one thing; a component has one job. A component script over ~50 lines moves logic to a composable or util.
- **No speculative abstraction.** Build for the second use when it arrives, not before.
- **Configurable over hard-coded.** If one agency might set a value differently, it belongs in Admin config. Generic workflow terms may be constants.
- **Change only what the task needs.** No drive-by refactors in a feature PR.

## TypeScript

- `strict` everywhere. No `any`; if unavoidable, `// eslint-disable-next-line` with a reason.
- Prefer `type` for unions and shapes, `interface` for objects meant to be extended.
- Model states as discriminated unions rather than optional flags (`{ status: 'created' } | { status: 'failed'; message }`).
- Derive types from the source: `z.infer<typeof schema>` for API bodies, Drizzle's inferred types for rows.
- Validate at boundaries (API input with Zod, env vars at start-up); trust types inside.
- Use `unknown` for caught errors and narrow.

## Vue

- `<script setup lang="ts">` with the Composition API only.
- Block order: `<template>` → `<script setup>` → `<style>`.
- `defineProps<{ … }>()` and `defineEmits<{ … }>()` type macros; defaults via destructuring.
- `ref()` over `reactive()`. `computed()` for derived state; no watchers that just copy values.
- Pinia setup stores (`defineStore('id', () => { … })`), one per domain; destructure with `storeToRefs()`.
- Components in PascalCase (file and template). Composables `useThing.ts` returning an object of refs and functions.
- Build UI from `src/components/shared/` primitives (see [Design system → Components](DESIGN_SYSTEM.md#components)); never a raw `<select>` or a hand-rolled toggle.
- Wire every new page, tab, metric card, or distinct page section/element into global feature visibility (`src/constants/features.ts`, `src/constants/featureTree.ts`, `useFeaturesStore().isEnabled(...)`, and `route.meta.feature` for pages/tabs), with grids and containers collapsing cleanly when items are hidden.

## Styling

- Tailwind utilities with semantic tokens (`text-content-muted`, `bg-surface`, `bg-primary`), not raw palette values. See [Design system](DESIGN_SYSTEM.md).
- Logical properties only (`ms-`, `pe-`, `text-start`, `border-s`) for right-to-left support.
- Repeated utility chains become a class in `@layer components` in `main.css`.
- Motion behind `motion-safe:`.

## Naming

| Thing                | Convention                     | Example                                           |
| -------------------- | ------------------------------ | ------------------------------------------------- |
| Files: components    | PascalCase `.vue`              | `PersonCardGrid.vue`                              |
| Files: TS modules    | camelCase, role suffix         | `crm.store.ts`, `crm.service.ts`, `orgRollups.ts` |
| Tests                | Next to the code, `.test.ts`   | `cardStatus.test.ts`                              |
| Variables, functions | camelCase, verbs for functions | `isProjectInPeriod`, `byNewestProject`            |
| Types, components    | PascalCase                     | `OrganisationBody`                                |
| Constants            | UPPER_SNAKE for true constants | `PICKER_RENDER_LIMIT`                             |
| Booleans             | `is`/`has`/`can` prefix        | `isArchived`, `canEdit`                           |
| Database             | `snake_case`, singular tables  | `staff_permission`                                |

Spelling: British English in UI text, docs and identifiers (`organisation`, `colour` in prose; follow library spelling for APIs like `color`).

## Comments and docs

- Every exported function, store action and composable has a one-line JSDoc saying **why** it exists or what it guarantees.
- A file may start with a short comment on its role (as in `functions/src/api/*.ts`).
- Don't narrate code. Comment the non-obvious: a constraint, a workaround, a business rule.
- Keep the docs in `docs/` current in the same PR as the change (see [`AGENTS.md`](../AGENTS.md)).

## Errors

- **API:** throw `ApiError(status, message)` for expected refusals; let unexpected errors reach the handler, which logs and returns a generic 500. Messages are written for the person using the app.
- **App:** catch at the boundary that can tell the user (composable or view) and show a toast, banner or inline error. Never swallow an error silently.
- Every async screen designs its loading, empty and error states.

## Logging

- App: `logger` from `src/utils/logger.ts`. No `console.log`.
- API: `logger` from `firebase-functions`, with a `[area]` prefix and structured fields.
- Never log tokens, passwords, `DATABASE_URL` or personal data (names, emails, notes).

## Git and commits

- Branch from `main`; keep PRs small and focused.
- [Conventional Commits](https://www.conventionalcommits.org/) (enforced): `feat:`, `fix:`, `refactor:`, `test:`, `ci:`, `chore:`. Use `docs:` for documentation-only changes so they don't trigger a release.
- Subject in the imperative, lower case after the prefix, no full stop: `fix: stop the page scrolling as well as the main area`.
- Commits go out under the author's own identity. No AI attribution trailers.

## Definition of done

- [ ] Meets the [Design system](DESIGN_SYSTEM.md) and [Accessibility](ACCESSIBILITY.md) rules (keyboard pass, contrast, labels).
- [ ] Meets [Security](SECURITY.md) rules (route `access`, Zod schema, no secrets).
- [ ] New pages, tabs, metrics, and distinct page sections are wired into global feature visibility (`src/constants/features.ts`, `src/constants/featureTree.ts`, `useFeaturesStore()`) so admins can toggle them in **Admin › Features**, and layouts adapt cleanly when hidden.
- [ ] Tests added or updated ([Testing](TESTING.md)); `npm test` and `npm --prefix functions run test:db` pass.
- [ ] `npm run lint` is clean.
- [ ] Docs updated as [`AGENTS.md`](../AGENTS.md) lists (database, routes, components, feature status, standards).
