# Accessibility

Last reviewed: 2026-12-07

AgencyOS is used all day by staff with different abilities, devices and settings. Accessibility is a requirement for every screen, not a polish step.

## Target

**[WCAG 2.2](https://www.w3.org/TR/WCAG22/) Level AA** for every screen, including Admin. This is the level the UK public-sector regulations and EN 301 549 (the EU standard behind the European Accessibility Act) refer to, so meeting it keeps the open-source release usable by organisations bound by them.

We also follow the [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/) for widget patterns (dialog, listbox, combobox, tabs, radio group) and the rule of ARIA: use a native element first; add ARIA only when no native element does the job.

## Principles (POUR, applied to this app)

| Principle      | What it means here                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Perceivable    | Text meets contrast; colour is never the only signal (levels, statuses and tag alerts also carry text, an icon or a score); icons that mean something have a label.                  |
| Operable       | Everything works by keyboard with a visible focus ring; no keyboard traps except a modal's intended focus trap; targets at least 24×24 px; motion respects `prefers-reduced-motion`. |
| Understandable | Labels on every input; errors say what is wrong and how to fix it, next to the field; consistent navigation and naming across modules.                                               |
| Robust         | Valid semantic HTML; the accessible name matches the visible label; status messages announced without moving focus.                                                                  |

## Component contracts

The shared primitives in `src/components/shared/` carry most of the accessibility work. Use them (see [Design system → Components](DESIGN_SYSTEM.md#components)) and they hold these promises; change one and keep its promise.

| Component                                   | Contract                                                                                                                                                                                                                                |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppButton`                                 | A native `<button>` with a `type`. Icon-only buttons take an `aria-label`. Disabled buttons use `disabled`, not just styling.                                                                                                           |
| `AppInput`                                  | A `<label>` tied to the input; `error` is linked with `aria-describedby` and sets `aria-invalid`; `required` is announced.                                                                                                              |
| `AppSelect`, `AppSearchableSelect`          | Combobox/listbox pattern: arrow keys move, Enter selects, Escape closes and returns focus to the trigger; the active option is announced.                                                                                               |
| `AppSegmented`                              | A radio group: one tab stop, arrow keys move between options.                                                                                                                                                                           |
| `AppTabs`                                   | Tabs pattern with `role="tablist"`, `aria-selected` and an accessible name via `label`.                                                                                                                                                 |
| `AppModal`, `AppConfirmModal`               | `role="dialog"`, `aria-modal="true"`, labelled by its title; focus moves in on open, is trapped, Escape closes (or, with unsaved edits, opens a "Discard changes?" prompt that Escape dismisses), focus returns to the opener on close. |
| `AppLoader`, `AppToastContainer`            | `role="status"` / `aria-live` region so loading and results are announced without stealing focus. Error toasts should be assertive (`aria-live="assertive"`); today all toasts share one polite region.                                 |
| `AppPagination`                             | A `<nav>` with a label; the current page has `aria-current="page"`.                                                                                                                                                                     |
| `AppTagIcons`, `LevelSummary`, status pills | Meaning is in text (visible or `sr-only`), not only colour or icon.                                                                                                                                                                     |

## Colour and contrast

Required ratios: **4.5:1** for normal text, **3:1** for large text (≥ 24 px, or ≥ 18.66 px bold), focus indicators and the boundaries of controls.

Checked against the tokens in `src/assets/main.css`:

| Pair                                                | Ratio | Use for                                                   |
| --------------------------------------------------- | ----- | --------------------------------------------------------- |
| `text-main` (slate-900) on `bg-surface` / `bg-base` | 17:1+ | All text ✅                                               |
| `text-muted` (slate-600) on white / slate-50        | ~7:1  | Secondary text ✅                                         |
| White on `primary` (blue-600)                       | 5.2:1 | Primary buttons ✅                                        |
| White on `danger` (red-600)                         | 4.8:1 | Danger buttons ✅                                         |
| White on `success` (green-600)                      | 3.8:1 | Large text or icons only ⚠️; use green-700 for small text |
| slate-400 on white (placeholders, `.input-base`)    | 2.6:1 | ❌ Not for any text; placeholders need slate-500 (4.8:1)  |
| amber-500 on white                                  | 2.2:1 | ❌ Decorative or with a dark label only                   |
| White on dark-mode `primary` (blue-500)             | 3.7:1 | ❌ For small button text; dark mode needs a darker fill   |

Rules:

- Pick text colours from the pairs marked ✅. When adding a new pair, check it with a contrast tool and add it to this table.
- Placeholders are hints, never labels. Every input has a visible label.
- Status colours (`UiColor`) always pair with a word, icon or number.

## Keyboard and focus

- Tab order follows reading order. Never use a positive `tabindex`.
- Every interactive element shows a visible focus ring (`focus-visible:ring-2 focus-visible:ring-primary`), as in the `.btn-*` classes. Never remove an outline without replacing it.
- **Focus not obscured (2.4.11):** the sticky page header in `AppPageLayout` must not cover the focused element; use `scroll-margin-top` / `scroll-padding-top` on scroll containers.
- Clickable cards (`AppCard interactive`, `.motion-lift`) are a single link or button, not a `<div @click>`.
- Clickable list rows use `.row-link` on the row's title button, so the row is one keyboard stop that names itself; links inside take `.row-raise` and stay separate stops.
- Everything clickable shows the pointer cursor; `main.css` sets it for buttons, `role="button"` and `summary`, which Tailwind 4 leaves on the default cursor.
- Drag-and-drop (2.5.7) always has a single-pointer or keyboard alternative.

## Structure and content

- One `<h1>` per page, from `AppPageHeader`; headings do not skip levels.
- Landmarks: `AppShell` provides `<nav>` and `<main>`; secondary regions use `<aside>` or `<section aria-labelledby>`.
- Each route sets a unique `document.title` (`<page> · AgencyOS`) from `meta.title`, so screen-reader and tab users know where they are.
- Tables use `<th scope>`; charts have a text or table alternative.
- Write plain, specific labels: "Log touchpoint", not "Submit". Error messages say what to do next.
- Dates and numbers use `src/utils/format.ts` so they read consistently.

## Motion

Animations are subtle and guarded with `motion-safe:` or `@media (prefers-reduced-motion: no-preference)`, as in `.motion-lift` and `.motion-icon-wiggle`. Nothing flashes more than three times a second. Nothing moves on its own for more than five seconds without a pause control.

## Testing

| Layer               | How                                                                                                               | When                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Lint                | `eslint-plugin-vuejs-accessibility` (`flat/recommended`) runs in `npm run lint` and the dev server.               | Every save / PR                |
| Automated page scan | axe DevTools or Lighthouse on the changed screen. Zero serious or critical issues.                                | Every UI PR                    |
| Keyboard pass       | Unplug the mouse: reach, operate and leave every control; check focus is always visible and never lost.           | Every UI PR                    |
| Zoom and reflow     | 200 % zoom and a 320 px wide viewport: no loss of content, no horizontal scroll except data tables.               | New screens                    |
| Screen reader       | NVDA + Firefox/Chrome on Windows, VoiceOver + Safari on macOS: names, roles, states and announcements make sense. | New components, before release |

See [Testing](TESTING.md) for where automated accessibility checks are heading.

## Known gaps

| Gap                                                                                    | WCAG                        | Proposed fix                                                                                                   |
| -------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| No "Skip to main content" link.                                                        | 2.4.1 Bypass Blocks         | Add a visually-hidden-until-focused link as the first element of `AppShell`, targeting `<main id="main">`.     |
| `document.title` does not change per route (`meta.title` exists but is unused for it). | 2.4.2 Page Titled           | Set it in `router.afterEach` from `meta.title`.                                                                |
| Route changes are not announced and focus stays where it was.                          | 4.1.3 / 2.4.3               | After navigation, move focus to the page `<h1>` (with `tabindex="-1"`) or announce the title in a live region. |
| Placeholder text (slate-400) fails contrast.                                           | 1.4.3                       | Change `.input-base` placeholder to slate-500.                                                                 |
| Dark-mode tokens are defined but untested; white on blue-500 fails for small text.     | 1.4.3                       | Audit before shipping a dark-mode toggle.                                                                      |
| No automated accessibility checks in CI.                                               | —                           | Add axe checks to component or end-to-end tests (see [Testing](TESTING.md)).                                   |
| `.label-base` is 11 px uppercase.                                                      | Readability (not a failure) | Consider 12 px and sentence case for long labels.                                                              |

## Keeping this current

Update this file when you add a shared component, a new colour pairing or an interaction pattern, and when you fix a known gap.
