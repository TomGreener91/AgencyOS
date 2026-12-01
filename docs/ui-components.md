# AgencyOS UI Primitives & Layout Guide

AgencyOS uses an in-house component library under `src/components/shared/` paired with semantic Tailwind CSS 4 utility classes in `src/assets/main.css`. **Do not install an off-the-shelf UI component library** and **do not build one-off styled controls** — always reuse or extend the primitives below via props.

---

## Core Rules

1. **No raw `<select>` elements**: Use `AppSelect` (single select, optional search) or `AppSearchableSelect` (multi-select or searchable single-select). Both extend `AppSelectBase` and use `useFloatingPanel` + `<Teleport to="body">` so dropdowns align consistently and never clip inside sticky headers or modals.
2. **Use `AppDateRangePicker` for period / date-range filters**: Never hand-roll separate period dropdowns or unstyled `<input type="date">` pairs for reporting windows.
3. **Use `AppButton` for actions and `AppSegmented` for view/mode toggles**: Avoid hand-rolled `radiogroup` markup or ad-hoc button border/radius overrides.
4. **Use `AppCard` for all cards**: Use `padding="sm"` and `accentColor` for entity grid cards (People, Organisations, Projects, Staff) so every entity card shares the same colored start-edge (`border-s-4`), header, and pinned footer rhythm.
5. **Extend via props, don't fork**: If an existing primitive lacks a size, variant, or slot, add a clean optional prop to the shared component rather than duplicating markup in a feature view.

---

## Form & Action Controls (`src/components/shared/ui/`)

| Component                 | Purpose                                                                                                                           | Key Props / Slots                                                                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AppButton.vue`           | Primary, secondary, danger, and ghost buttons                                                                                     | `variant` (`'primary' \| 'secondary' \| 'danger' \| 'ghost'`), `size` (`'sm' \| 'md'`), `type`, `disabled`                                                   |
| `AppInput.vue`            | Labelled text/number/date input with error state                                                                                  | `modelValue`, `label`, `type`, `placeholder`, `error`, `disabled`, `required`, `inputClass`, `#leading`                                                      |
| `AppSelect.vue`           | Single-select dropdown (extends `AppSelectBase`)                                                                                  | `modelValue`, `options: AppSelectOption[]`, `label`, `ariaLabel`, `placeholder`, `searchable`, `required`, `disabled`, `selectClass`                         |
| `AppSearchableSelect.vue` | Searchable single/multi-select with tag chips (extends `AppSelectBase`)                                                           | `modelValue: string[]`, `options: SelectOption[]`, `multi` (default `true`), `label`, `placeholder`, `disabled`                                              |
| `AppDateRangePicker.vue`  | Preset + custom `From`/`To` date range popover                                                                                    | `modelValue: DateRangeValue`, `label`, `ariaLabel`, `triggerClass` (uses helpers in `src/utils/date.ts`)                                                     |
| `AppSegmented.vue`        | Radio-group segmented toggle with optional icons & counts                                                                         | `modelValue: T`, `options: { value: T; label: string; count?: number; icon?: Component }[]`, `label`                                                         |
| `AppPagination.vue`       | "Showing x–y of z" with Previous / Next and page numbers; pair with `usePagination` (page in the URL, resets when filters change) | `page: Page<T>` (from `usePagination`) with `@change`, or `cursor: CursorPage<T>` (Previous / Next only) with `@prev` / `@next`; `noun`, `label`, `anchorId` |
| `AppTabs.vue`             | Underline tab bar for view sections (matches CRM tabs)                                                                            | `modelValue: T`, `options: AppTabOption<T>[]` (type from `appTabs.ts`; `value`, `label`, `icon`, `badge`, `badgeVariant`), `label` (accessible name)         |
| `AppColorPicker.vue`      | Semantic `UiColor` palette picker                                                                                                 | `modelValue`                                                                                                                                                 |
| `AppIconPicker.vue`       | Lucide icon key picker (`src/constants/icons.ts`)                                                                                 | `modelValue`                                                                                                                                                 |

> **Note:** `AppSelectBase.vue` is the shared internal foundation behind `AppSelect` and `AppSearchableSelect`. Feature code should import `AppSelect` or `AppSearchableSelect`, not `AppSelectBase`.
>
> Searchable selects render at most `PICKER_RENDER_LIMIT` (50) filtered options (`src/utils/selectOptions.ts`) and show a "Showing 50 of N. Type to narrow the list." hint when more match; keyboard navigation covers the shown options only.

---

## Surfaces, Modals & Feedback (`src/components/shared/ui/`)

| Component               | Purpose                                                           | Key Props / Slots                                                                                                                              |
| ----------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppCard.vue`           | Standard card container with optional header & colored start-edge | `title`, `description`, `padding` (`'none' \| 'sm' \| 'md'`), `noPadding`, `interactive`, `accentColor`, `#header`, `#action`                  |
| `AppStatCard.vue`       | KPI / metric summary card                                         | `title`, `value`, `subtitle`, `icon`, `color: UiColor`, `variant` (`'compact' \| 'standard' \| 'horizontal'`)                                  |
| `AppBadge.vue`          | Compact status pill                                               | `variant` (`'success' \| 'warning' \| 'danger' \| 'neutral' \| 'info' \| 'blue' \| 'emerald' \| 'amber' \| 'indigo' \| 'purple' \| 'default'`) |
| `AppIconPill.vue`       | Tinted pill icon badge                                            | `icon`, `color: UiColor`, `size` (`'sm' \| 'md' \| 'lg'`)                                                                                      |
| `AppModal.vue`          | Accessible teleported dialog with focus trap & ESC close          | `isOpen`, `title`, `maxWidth`, `closeOnBackdrop`, `#footer`                                                                                    |
| `AppConfirmModal.vue`   | Confirmation dialog built on `AppModal`                           | `isOpen`, `title`, `message`, `confirmLabel`, `cancelLabel`, `variant` (`'primary' \| 'danger' \| 'warning'`), `loading`                       |
| `AppLoader.vue`         | Inline spinner (`role="status"`)                                  | `size`, `label`, `colorClass`                                                                                                                  |
| `AppLoadingScreen.vue`  | Full-page or panel loading state                                  | `message`, `fullPage`                                                                                                                          |
| `AppPageHeader.vue`     | Page `<h1>` title, muted description & right-aligned `#actions`   | `title`, `description`, `#actions`                                                                                                             |
| `AppToastContainer.vue` | Global toast notification stack (driven by `useToastStore`)       | Mounted once in `App.vue`                                                                                                                      |

Shared colour tokens live in `src/components/shared/ui/uiColors.ts` (`UiColor`, `UI_COLOR_MAP`, `UI_COLOR_HEX`).

---

## Layout & Tags (`src/components/shared/layout/` & `tags/`)

- **`AppShell.vue`**: Persistent sidebar + mobile top bar + scrollable `<main>` viewport (`IS_SCROLLED_KEY` provided for sticky headers).
- **`AppPageLayout.vue`**: Page container with a full-bleed sticky `#header` slot (`backdrop-blur-sm` + scroll border) and `max-w-7xl` padded content area.
- **`AppSidebar.vue`**: Primary navigation and quick actions.
- **`AppTagPicker.vue`**, **`AppTagChip.vue`**, **`AppTagIcons.vue`**, **`AppTagAlerts.vue`**: Tag selection, chips, compact icon badges, and danger/warning/info tag alert banners. `AppTagIcons` is also used beside the name on person and organisation pages: its hover text carries the tag's alert message (or description), and `inheritedFrom` (tag id → unit name) labels alert tags inherited from a parent organisation.

---

## Semantic CSS Classes (`src/assets/main.css`)

- **Typography**: `.lead`, `.muted`, `.label-base`, `.crumb-link`
- **Controls & Surfaces**: `.input-base`, `.card-surface`, `.tag-chip`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-ghost`
- **Micro-interactions**: `.motion-lift`, `.motion-icon-pop`, `.motion-icon-wiggle`, `.motion-chevron` (all `motion-safe:` guarded)
