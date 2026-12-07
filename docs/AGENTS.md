# Guide for AI agents and contributors

Last reviewed: 2026-12-07

The root [`AGENTS.md`](../AGENTS.md) holds the short rules every coding agent loads automatically. This file is the longer companion: which document governs what, how to work through a change, and what "done" means. Human contributors should follow it too.

## The documents

The eight documents below are the **single source of truth** for AgencyOS. There are no other reference docs: if something is true about the product or the code and worth writing down, it belongs in one of these. Don't add specs, plans or design notes to `docs/`: record a decision in the [Architecture decision log](ARCHITECTURE.md#10-decision-log) and the result in the document it changes. Working notes for a task stay out of the repo (`.superpowers/` is git-ignored for that); git history keeps the earlier specs and plans.

| Document                          | Holds                                                                                                                                           | Read it when you…                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [PRD](PRD.md)                     | Purpose, principles, users, scope, user stories with acceptance criteria, feature catalogue, non-functional requirements, roadmap, known issues | Need to know what a feature is for, its status, or what is out of scope       |
| [Architecture](ARCHITECTURE.md)   | Stack, repository layout, front-end data flow and caches, API standards, **every route and its access**, environments, deploying, decision log  | Decide where code belongs, add or change a route, store or cache, or touch CI |
| [Database](DATABASE.md)           | ER diagram, **every table and column**, access matrix, derived values, read and write paths, schema changes, seed, data protection              | Touch the schema, a query or stored data                                      |
| [Security](SECURITY.md)           | OWASP Top 10 (2025) mapping, ASVS L2 target, rules for every change, threat-model checklist, known gaps                                         | Add a route, upload, secret, dependency or kind of personal data              |
| [Accessibility](ACCESSIBILITY.md) | WCAG 2.2 AA target, component contracts, contrast table, keyboard and structure rules, testing, known gaps                                      | Build or change anything a user sees or operates                              |
| [Design system](DESIGN_SYSTEM.md) | Principles, tokens, brand palette, semantic classes, **every shared component and its props**, patterns, RTL, voice                             | Choose colours, spacing, type, motion, a component or a pattern               |
| [Code style](CODE_STYLE.md)       | Tooling, TypeScript, Vue and styling conventions, naming, comments, errors, logging, commits, definition of done                                | Write any code or commit message                                              |
| [Testing](TESTING.md)             | Strategy, suites, CI checks, what each change needs, gaps                                                                                       | Decide what tests a change needs                                              |

## Working through a change

1. **Understand.** Find the feature and its acceptance criteria in the [PRD](PRD.md). If the request conflicts with one of these documents, say so before writing code.
2. **Locate.** Use [Architecture](ARCHITECTURE.md) to find the layer; search for an existing util, composable or component before writing a new one.
3. **Plan the edges.** Who may do this ([Security](SECURITY.md), [Database §5](DATABASE.md#5-access-matrix))? What does it look like loading, empty, failed, and with 1,000 rows ([Design system](DESIGN_SYSTEM.md))? How does it work by keyboard ([Accessibility](ACCESSIBILITY.md))?
4. **Build** following [Code style](CODE_STYLE.md): the smallest change that does the job, no unrelated refactors.
5. **Test** as [Testing](TESTING.md) requires.
6. **Document** in the same change (below).

## Ground rules

- **Configurable, not hard-coded.** Anything one agency would set differently goes in Admin config. Ask if unsure.
- **The API decides access.** Never rely on hiding UI; every route declares `access` and has a 403 test.
- **No secrets in code or `VITE_` variables.**
- **Use the shared components.** No raw `<select>`, no one-off buttons, no new UI library.
- **Logical CSS properties** and **`motion-safe:`** always.
- **Don't run builds, linters or test suites unless asked**; when asked to verify, use the commands in the root `AGENTS.md`.
- **Ask before** destructive commands, adding history or audit tables, new dependencies, or changing a standard in these documents.

## Keeping docs current

Update in the same commit as the change. Check each name you write against the code.

| You changed…                                                    | Update                                                                                                                                                                                          |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A table, column, index or stored field                          | [Database §4](DATABASE.md#4-column-reference) (run `npm --prefix functions run docs:schema`; describe a new table in `functions/scripts/schema-docs.tables.json`) and any section that names it |
| A derived value, query path, write path or the seed             | [Database](DATABASE.md) §6–§10                                                                                                                                                                  |
| A route, its body or the access it needs                        | [Architecture §7](ARCHITECTURE.md#7-route-catalogue); [Database §5](DATABASE.md#5-access-matrix) if a table's access changed                                                                    |
| A store, cache, composable data path or the API's configuration | [Architecture §5–§6](ARCHITECTURE.md#5-front-end-data-flow)                                                                                                                                     |
| An environment, secret, variable or workflow                    | [Architecture §8](ARCHITECTURE.md#8-environments-and-deployment); [Testing → CI](TESTING.md#ci) for checks                                                                                      |
| A shared component, token, semantic class or UI pattern         | [Design system](DESIGN_SYSTEM.md); [Accessibility](ACCESSIBILITY.md#component-contracts) if its contract changed                                                                                |
| Auth, access rules, headers, CSP, storage rules, secrets        | [Security](SECURITY.md)                                                                                                                                                                         |
| A feature's scope or status                                     | [PRD](PRD.md): scope (§4), user stories (§5), feature catalogue (§6), roadmap (§10)                                                                                                             |
| An architectural choice                                         | [Architecture decision log](ARCHITECTURE.md#10-decision-log)                                                                                                                                    |
| A known gap or issue (fixed or found)                           | The "Known gaps" table in the relevant standard, or [PRD §11](PRD.md#11-known-issues-and-backlog)                                                                                               |

Use the `docs:` commit prefix for documentation-only changes.

## Definition of done

The checklist is in [Code style](CODE_STYLE.md#definition-of-done). A change is not done while one of these documents says it should be otherwise: either fix the change or propose an update to the document.
