# Execution Guardrails

- **Scope & Output**: Target diffs/modified blocks only (no full-file dumps). Preserve unrelated code and comments. Never perform unsolicited refactoring.
- **Command Boundaries**: Do **not** run build scripts, linters, formatters, or test suites unless explicitly requested. Prefix terminal commands with `rtk run -- <cmd>` when `rtk` is available in PATH; otherwise, run commands directly.
- **Ask First**: before destructive commands, new dependencies, history or audit tables, or changing a standard in `docs/`.

---

# Documentation (Single Source of Truth)

The eight documents in `docs/` are the only reference docs. Read the ones that apply before a change, and update them **in the same commit** as the change they describe. Check each name you write against the code.

| Document                | Covers                                                                                                  | Update when you change                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `docs/PRD.md`           | Scope, user stories, feature catalogue, non-functional requirements, roadmap, known issues              | A feature's scope or status                                              |
| `docs/ARCHITECTURE.md`  | Stack, layout, data flow and caches, every API route and its access, environments, deploying, decisions | A route, its body or access, a store or cache, Function config, CI       |
| `docs/DATABASE.md`      | Every table and column, access matrix, derived values, read and write paths, schema changes             | A table, column, index, stored or derived field, query path or seed      |
| `docs/SECURITY.md`      | OWASP Top 10 (2025) mapping, ASVS L2 target, rules, known gaps                                          | Auth, access rules, headers, CSP, storage rules, secrets, personal data  |
| `docs/ACCESSIBILITY.md` | WCAG 2.2 AA target, component contracts, contrast, testing                                              | A shared component's behaviour, a colour pairing, an interaction pattern |
| `docs/DESIGN_SYSTEM.md` | Tokens, semantic classes, every shared component and its props, patterns                                | A token, `main.css` class, shared component or UI pattern                |
| `docs/CODE_STYLE.md`    | Conventions, naming, errors, logging, commits, definition of done                                       | A convention or tooling                                                  |
| `docs/TESTING.md`       | Strategy, suites, CI checks                                                                             | A test suite or CI check                                                 |

- **Known gaps**: record a gap or issue (found or fixed) in that document's known-gaps table or the PRD's known issues.
- **Schema reference**: after a migration, run `npm --prefix functions run docs:schema` to regenerate the column reference in `docs/DATABASE.md`, and add a description for any new table to `functions/scripts/schema-docs.tables.json`.
- **No specs or plans in the repo**: record decisions in the ARCHITECTURE decision log and results in the doc they change. Task working notes go in `.superpowers/` (git-ignored).

---

# Architecture & Conventions: Vue 3 + Vite + Tailwind 4 (TS Strict)

## Directory & Module Structure

- `src/stores/*.store.ts`: Domain-specific Pinia setup stores (`defineStore('id', () => { ... })`). Never mega-stores. Always use `storeToRefs()` for destructuring.
- `src/services/*.service.ts`: External API calls and business logic.
- `src/composables/`: Shared stateful logic. Extract logic here if a component script exceeds 50 lines.
- `src/router/`: Routes must use dynamic imports (`() => import('@/views/Foo.vue')`).
- `src/utils/logger.ts`: **No `console.log`**. Use imported `logger` (`logger.info()`, `logger.error()`).

## Vue SFC & Component Standards

- **Block Order**: Strictly `<template>` -> `<script setup lang="ts">` -> `<style>`.
- **Reactivity**: Prefer `ref()` over `reactive()` for all state.
- **Props & Emits**: Pure type compiler macros (`defineProps<{ ... }>()`, `defineEmits<{ ... }>()`).
- **Icons**: Lucide Icons. Base SVGs must use `currentColor` to allow color injection via Tailwind text classes.
- **Core UI Primitives**: Do **not** install an off-the-shelf UI library or build one-off controls. Reuse and extend `src/components/shared/ui/` (`AppButton`, `AppInput`, `AppSelect`, `AppSearchableSelect`, `AppDateRangePicker`, `AppCard`, `AppBadge`, `AppSegmented`, `AppModal`, `AppConfirmModal`, `AppStatCard`) and `src/components/shared/layout/` (`AppPageLayout`, `AppPageHeader`) — never use raw `<select>` elements or hand-rolled view toggles. See `docs/DESIGN_SYSTEM.md` for the full catalogue.
- **Global Feature Visibility**: Every new page, tab, metric card, or distinct page section/element must support global admin on/off toggling: add its key (with `parent`) in `src/constants/features.ts`, place it in the 3-tier `Page → Section/Tab → Item` hierarchy in `src/constants/featureTree.ts` (`featureTree.test.ts` enforces 100% coverage), guard routes/tabs/UI with `useFeaturesStore().isEnabled(...)` (and `route.meta.feature` for pages/tabs), and ensure parent grids collapse cleanly when items are hidden.

## Styling (Tailwind CSS 4)

- **RTL-First**: Strictly use logical properties (`ms-`, `pe-`, `text-start`, `border-s`) instead of physical (`ml-`, `pr-`, `text-left`, `border-l`).
- **Theme & Tokens**: Theme variables live in `src/assets/main.css` (`@theme`). Use semantic tokens (`text-primary`, `bg-surface`) over fixed brand values.
- **Base Typography**: Style standard HTML elements (`h1`-`h3`) globally inside `@layer base` via `@apply` in `main.css`.
- **Reusable Component Classes**: Avoid repeating long utility chains across templates. Extract recurring UI patterns into semantic classes in `@layer components` (e.g., `.lead`, `.muted`, `.card-surface`) using `@apply` in `main.css`. Keep templates lean and declarative.
- **Motion**: Use subtle micro-interactions guarded with `motion-safe:`.

## Quality & Workflow

- **JSDoc**: Include a 1-line JSDoc summary explaining intent/"why" for every exported function, action, and composable.
- **Error UI**: Never fail silently; pair async error handling with visible UI feedback (toast/banner/skeleton).
- **Commits**: Conventional commit prefixes (`feat:`, `fix:`, `docs:`; see `docs/CODE_STYLE.md`). Use `docs:` for documentation-only changes to avoid triggering automated releases.
- **Quality commands** (when asked to verify): `npm run lint` (ESLint + Stylelint + Prettier + vue-tsc), `npm run lint:fix`, `npm run build`, `npm run health-check` (CI gate: grade must be A–C).
