# Design system

Last reviewed: 2026-12-07

How AgencyOS looks and behaves, the tokens and components it is built from, and the rules that keep every module consistent. The tokens live in `src/assets/main.css`; the components in `src/components/shared/`. Accessibility rules that constrain these choices are in [Accessibility](ACCESSIBILITY.md).

Update this file in the same commit as any change to a token, semantic class, shared component (its props, slots or variants) or UI pattern.

## Design principles

1. **Calm and dense.** Staff live in this app. Favour clear hierarchy and scannable data over decoration.
2. **One way to do a thing.** A select is always `AppSelect`; a card is always `AppCard`; a page always starts with `AppPageHeader`. Extend a primitive with a prop before making a new one.
3. **Configurable, not branded in code.** Company-specific names, colours for tags and labels come from Admin. The code ships neutral tokens.
4. **Accessible by default.** Contrast, focus and reduced motion are built into the tokens and primitives, so a screen built from them starts compliant.
5. **Direction-agnostic.** Every layout works right-to-left without changes.

## Layers

```
Tokens (@theme in main.css)  →  Semantic classes (@layer components)  →  Shared components (src/components/shared)  →  Feature components and views
```

Feature code consumes the right-most layer it can. Reaching back to raw palette values (`bg-blue-600`, `#2563eb`) in a feature is a smell: add or use a semantic token instead.

## Tokens

### Colour

Brand palette (`--color-brand-{hue}-{step}`) is the raw material. Feature code uses the semantic tokens:

| Token                       | Light               | Dark                | Use                                 |
| --------------------------- | ------------------- | ------------------- | ----------------------------------- |
| `primary` / `primary-hover` | blue-600 / blue-700 | blue-500 / blue-400 | Primary actions, links, focus rings |
| `danger`                    | red-600             | —                   | Destructive actions, errors         |
| `success`                   | green-600           | —                   | Positive states (with text or icon) |
| `background`                | slate-50            | slate-950           | Page background                     |
| `surface`                   | white               | slate-900           | Cards, modals, panels               |
| `content`                   | slate-900           | slate-50            | Body text and headings              |
| `content-muted`             | slate-600           | slate-400           | Secondary text, descriptions        |

Categorical colours for tags, levels and stat cards come from `UiColor` in `src/components/shared/ui/uiColors.ts` (`UI_COLOR_MAP`, `UI_COLOR_HEX`). Admins pick from that palette; never accept arbitrary hex from users.

Colour is never the only signal; see the contrast table in [Accessibility](ACCESSIBILITY.md#colour-and-contrast) before choosing a text/background pair.

**Gaps:** there are no semantic tokens yet for `warning`, `info`, borders (`border-slate-200` is used directly) or focus offset. Add them here before using new raw values.

### Typography

- Family: Inter, then the system UI stack (`--font-sans`).
- Headings are styled globally in `@layer base`: `h1` 2xl → 3xl, `h2` xl → 2xl, `h3` lg → xl. Don't restyle headings per view; pick the right level.
- Body text `text-sm` (14 px) in dense UI, `text-base` for reading content. `.lead` for intro text, `.muted` for secondary, `.label-base` for field labels.
- Numbers in tables and stat cards use tabular figures (`tabular-nums`) so columns align.

### Spacing and layout

- Tailwind's 4 px scale only. No arbitrary values (`p-[13px]`) unless matching an external constraint, with a comment.
- Pages: `AppPageLayout` gives a sticky header and a padded content area that fills the width beside the sidebar (no max width), so tables and grids use wide screens.
- Long free text on a page (notes, descriptions) carries its own `max-w-prose` to keep lines readable; modals are already width-capped.
- Card grids: 1 column on mobile, 2 at `md`, 3 at `lg`, 4 at `xl` or `2xl`. Extra breakpoint `2xl` = 1440 px.
- The sidebar is fixed from `lg` (1024 px); below that it is a drawer opened from the top bar, so tablets get the full width.
- Components that sit in columns of different widths (stat rows, detail headers, tables, tree rows) size themselves with container queries (`@container`, `@md:`, `@3xl:`) rather than viewport breakpoints. Secondary header actions drop to icon-only (with `aria-label` and `title`) below `@3xl`.
- Tab rows stay on one line and scroll sideways (`overflow-x-auto no-scrollbar`); button labels never wrap (`whitespace-nowrap`). Below `md` the CRM sections become a menu button beside the CRM search.
- `AppPageHeader` keeps its actions on the title row at every width; below `sm` their labels become screen-reader text, so pages with and without an add button line up.
- The page header only sticks from `lg`; on smaller screens it scrolls away so tall filter panels stay reachable. Filter panels use two columns on phones.
- Controls are at least 36–38 px tall (`min-h-[38px]` on inputs and buttons), above the 24 px minimum target size.

### Radius, borders and elevation

| Element            | Radius         | Border    | Shadow                            |
| ------------------ | -------------- | --------- | --------------------------------- |
| Inputs, buttons    | `rounded-lg`   | slate-200 | `shadow-2xs`/`shadow-sm`          |
| Cards, panels      | `rounded-xl`   | slate-200 | `shadow-sm`, `shadow-md` on hover |
| Chips, pills, dots | `rounded-full` | —         | none                              |
| Modals             | `rounded-3xl`  | —         | `shadow-2xl`                      |

Entity cards (people, organisations, projects, staff) use `AppCard padding="sm"` with `accentColor`, which draws a `border-s-4` start edge.

### Motion

- Durations 150 ms for hover/press, up to 300 ms for colour-scheme and panel transitions. Ease-out.
- Every transform or animation is wrapped in `motion-safe:` or a `prefers-reduced-motion: no-preference` query.
- Use the existing classes: `.motion-lift` (cards), `.motion-icon-pop` and `.motion-icon-wiggle` (icons in a `group`), `.motion-chevron` (disclosures), `motion-safe:active:scale-[0.98]` (buttons).

### Iconography

- [Lucide](https://lucide.dev/) via `lucide-vue-next`, 16 px in dense UI, 20 px in headers. Stroke inherits `currentColor`; colour comes from a text class.
- Icons that admins can choose are keyed in `src/constants/icons.ts`.
- An icon next to text is decorative (`aria-hidden="true"`). An icon on its own needs an accessible name.

### Brand palette

The raw values behind the semantic tokens (`--color-brand-*` in `@theme`). Use them only to define a token.

| Hue    | Steps and values                                                                                                                 |
| ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| slate  | 25 `#fff`, 50 `#f8fafc`, 100 `#f1f5f9`, 200 `#e2e8f0`, 400 `#94a3b8`, 600 `#475569`, 800 `#1e293b`, 900 `#0f172a`, 950 `#020617` |
| blue   | 50 `#eff6ff`, 100 `#dbeafe`, 400 `#60a5fa`, 500 `#3b82f6`, 600 `#2563eb`, 700 `#1d4ed8`, 900 `#1e3a8a`                           |
| red    | 50 `#fef2f2`, 100 `#fee2e2`, 400 `#f87171`, 500 `#ef4444`, 600 `#dc2626`                                                         |
| green  | 100 `#d1fae5`, 400 `#34d399`, 500 `#10b981`, 600 `#059669`                                                                       |
| amber  | 100 `#fef3c7`, 500 `#f59e0b`, 600 `#d97706`                                                                                      |
| purple | 100 `#f3e8ff`, 400 `#a78bfa`, 500 `#8b5cf6`, 600 `#7c3aed`                                                                       |

Token names are shared with the other apps in the suite. An instance overrides them from an optional `branding/` folder through `@greener-games/vite-branding`; `branding.config.ts` maps each brand colour to the theme. White card and input backgrounds do not follow `surface`.

## Semantic classes

Defined in `@layer components` in `src/assets/main.css`. Use them instead of repeating long utility chains.

| Class                                                                        | Use                                                                                 |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `.lead`, `.muted`                                                            | Intro text; secondary small text                                                    |
| `.label-base`                                                                | Field labels (11 px, semibold, uppercase, slate-600)                                |
| `.crumb-link`                                                                | Breadcrumb links with focus ring                                                    |
| `.row-link`                                                                  | Stretches a row's main button over its `relative` row                               |
| `.row-raise`                                                                 | Keeps a link or control in a `.row-link` row clickable                              |
| `.input-base`                                                                | Text inputs: 38 px min height, slate-200 border, primary focus ring, disabled state |
| `.card-surface`                                                              | A plain surface: `surface`, `rounded-xl`, border, `shadow-sm`                       |
| `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-ghost`                | Button styles behind `AppButton` (focus ring, disabled, `motion-safe` press)        |
| `.tag-chip`                                                                  | Rounded tag chip                                                                    |
| `.score-dot`                                                                 | A level dot (36 px, focusable, `motion-safe` hover scale)                           |
| `.motion-lift`, `.motion-icon-pop`, `.motion-icon-wiggle`, `.motion-chevron` | Micro-interactions, all reduced-motion safe                                         |
| `.no-scrollbar`                                                              | Hide a scrollbar on a scrollable strip                                              |

## Components

AgencyOS uses an in-house component library under `src/components/shared/`. **Do not install an off-the-shelf UI library** and **do not build one-off styled controls**: reuse or extend these through props. Each component's accessibility promise is in [Accessibility](ACCESSIBILITY.md#component-contracts).

### Rules

1. **No raw `<select>`.** Use `AppSelect` (single, optional search) or `AppSearchableSelect` (multi or searchable single). Both extend `AppSelectBase` and use `useFloatingPanel` with `<Teleport to="body">`, so dropdowns align and never clip inside sticky headers or modals. Feature code never imports `AppSelectBase`.
2. **Date ranges use `AppDateRangePicker`**, never hand-rolled period dropdowns or bare `<input type="date">` pairs.
3. **Actions use `AppButton`; view or mode toggles use `AppSegmented`** (or `AppTabs` for sections). No hand-rolled radio groups or ad-hoc button overrides.
4. **Cards use `AppCard`.** Entity grid cards (people, organisations, projects, staff) use `padding="sm"` and `accentColor`, so every entity card shares the coloured start edge (`border-s-4`), header and pinned footer rhythm.
5. **Extend via props, don't fork.** If a primitive lacks a size, variant or slot, add an optional prop to it rather than duplicating markup.

### Form and action controls (`shared/ui/`)

| Component             | Purpose                                                     | Props / slots                                                                                                                                        |
| --------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppButton`           | Primary, secondary, danger and ghost buttons                | `variant` (`primary` \| `secondary` \| `danger` \| `ghost`), `size` (`sm` \| `md`), `type`, `disabled`                                               |
| `AppInput`            | Labelled text/number/date input with error state            | `modelValue`, `label`, `type`, `placeholder`, `error`, `disabled`, `required`, `id`, `inputClass`, `#leading`                                        |
| `AppSelect`           | Single-select dropdown                                      | `modelValue`, `options: AppSelectOption[]`, `label`, `ariaLabel`, `placeholder`, `searchable`, `required`, `disabled`, `selectClass`                 |
| `AppSearchableSelect` | Searchable single or multi-select with chips                | `modelValue: string[]`, `options: SelectOption[]`, `multi` (default `true`), `label`, `placeholder`, `disabled`                                      |
| `AppFilterPanel`      | Wrapper for a page's filter fields                          | `canClear`, `@clear`, default slot; selects inside show one line ("Manager +1") and an × to clear                                                    |
| `AppDateRangePicker`  | Preset and custom From/To range popover                     | `modelValue: DateRangeValue`, `label`, `ariaLabel`, `triggerClass` (helpers in `src/utils/date.ts`)                                                  |
| `AppSegmented`        | Radio-group segmented toggle with optional icons and counts | `modelValue: T`, `options: { value; label; count?; icon? }[]`, `label`                                                                               |
| `AppTabs`             | Underline tab bar for sections                              | `modelValue: T`, `options: AppTabOption<T>[]` (`value`, `label`, `icon`, `badge`, `badgeVariant`; from `appTabs.ts`), `label`                        |
| `AppPagination`       | "Showing x–y of z" with Previous/Next and page numbers      | `page: Page<T>` (from `usePagination`, page in the URL) with `@change`, or `cursor: CursorPage<T>` with `@prev`/`@next`; `noun`, `label`, `anchorId` |
| `AppColorPicker`      | `UiColor` palette picker                                    | `modelValue`                                                                                                                                         |
| `AppIconPicker`       | Lucide icon key picker (`src/constants/icons.ts`)           | `modelValue`                                                                                                                                         |

Filter fields sit inside `AppFilterPanel`, which provides `SELECT_DISPLAY_KEY` (`selectDisplay.ts`): selects in it summarise multi-selections on one line, with the full list on hover, instead of chips, and show an × to clear once set. It ends with a "Clear all filters" button when `canClear` is true. Selects in forms and modals keep chips and have no ×, unless given `clearable`.

Searchable selects render at most `PICKER_RENDER_LIMIT` (50) filtered options (`src/utils/selectOptions.ts`) and show "Showing 50 of N. Type to narrow the list." when more match; keyboard navigation covers the shown options.

### Surfaces, modals and feedback (`shared/ui/`)

| Component           | Purpose                                                                                  | Props / slots                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `AppCard`           | Card with optional header and coloured start edge                                        | `title`, `description`, `padding` (`none` \| `sm` \| `md`), `noPadding`, `interactive`, `accentColor`, `#header`, `#action`   |
| `AppStatCard`       | KPI or metric card                                                                       | `title`, `value`, `subtitle`, `icon`, `color: UiColor`, `variant` (`compact` \| `standard` \| `horizontal`)                   |
| `AppBadge`          | Compact status pill                                                                      | `variant` (`success`, `warning`, `danger`, `neutral`, `info`, `blue`, `emerald`, `amber`, `indigo`, `purple`, `default`)      |
| `AppIconPill`       | Tinted icon badge                                                                        | `icon`, `color: UiColor`, `size` (`sm` \| `md` \| `lg`)                                                                       |
| `AppModal`          | Teleported dialog with focus trap and Escape close; asks before discarding unsaved edits | `isOpen`, `title`, `maxWidth`, `closeOnBackdrop`, `dirty`, `#default` / `#footer` (slot prop `requestClose`), `#header-extra` |
| `AppConfirmModal`   | Confirmation dialog on `AppModal`                                                        | `isOpen`, `title`, `message`, `confirmLabel`, `cancelLabel`, `variant` (`primary` \| `danger` \| `warning`), `loading`        |
| `AppEmptyState`     | Nothing-to-show message with an optional next step                                       | `message`, `icon`, `dashed`, `#action`                                                                                        |
| `AppLoader`         | Inline spinner (`role="status"`)                                                         | `size`, `label`, `colorClass`                                                                                                 |
| `AppLoadingScreen`  | Full-page or panel loading state                                                         | `message`, `fullPage`                                                                                                         |
| `AppPageHeader`     | Page `<h1>`, muted description, end-aligned actions                                      | `title`, `description`, `#actions`                                                                                            |
| `AppDetailHeader`   | Detail-page header with back link                                                        | `title`, `backTo`, `backLabel`, `#breadcrumbs`, `#leading`, `#title-suffix`, `#meta`, `#actions`, `#tabs`                     |
| `AppToastContainer` | Global toast stack, driven by `useToastStore`                                            | Mounted once in `App.vue`                                                                                                     |
| `StaffAvatar`       | A staff member's profile photo, or initials when there is none or it fails to load       | `name`, `photoUrl`, `label` (only when no name is shown beside it); size and colours via `class`                              |

Categorical colours live in `shared/ui/uiColors.ts` (`UiColor`, `UI_COLOR_MAP`, `UI_COLOR_HEX`).

### Layout and tags (`shared/layout/`, `shared/tags/`)

- **`AppShell`**: persistent sidebar, mobile top bar and scrollable `<main>` (provides `IS_SCROLLED_KEY` for sticky headers).
- **`AppPageLayout`**: page container with a full-bleed sticky `#header` slot (`backdrop-blur-sm` and a border once scrolled) and a full-width padded content area.
- **`AppSidebar`**: primary navigation and quick actions.
- **`AppTagPicker`, `AppTagChip`, `AppTagIcons`, `AppTagAlerts`**: tag selection, chips, compact icon badges and danger/warning/info alert banners. `AppTagIcons` also sits beside the name on person and organisation pages: its hover text carries the tag's alert message (or description), and `inheritedFrom` (tag id → unit name) labels alert tags inherited from a parent organisation. On CRM cards it uses `size="md"`, `shape="square"` and `max` (the rest collapse into a "+N" button that opens an "Assigned" list), plus `extra` chips from `useCardFieldChips` for custom-field answers marked "Show on cards". A chip shows the item's short code (`attrs.shortCode`, e.g. "EU") when set, else its icon; admins choose Icon or Text per tag or option with "Show on cards as" in `AdminConfigItemModal`; answers with neither show their initials.

### CRM building blocks (`src/components/crm/`)

- **`levels/LevelSummary`**: boxed Relationship and Importance dots with an n/5 score.
- **`cards/CardStatusFooter`**: tinted footer band with a status label; rules in `src/utils/cardStatus.ts`.
- **`organisations/OrgRollupCards`, `people/PersonMetricCards`**: rows of `AppStatCard`s driven by the page's period picker. Revenue counts projects whose start date (else created date) falls in the period (`isProjectInPeriod` in `src/utils/project.ts`); project lists sort newest first (`byNewestProject`). Person figures come from `src/utils/personRollups.ts` (linked projects, check-in window, next step) plus a server touchpoint count (`usePersonActivityCount`).
- **`CrmDetailHeader`**: the person and organisation page header. Top row: avatar, title, title extras (star, tags) and subtitle, with the actions beside them; the actions wrap below when the title needs the room. Bottom row: a fact line (`#meta` badges and levels, plus "Last touched") with `#toolbar` page controls (period picker, sub-units) on its right.
- **Clickable rows**: touchpoint and action rows open their read view anywhere on the row. The title is a button with `.row-link`; links and the done toggle inside take `.row-raise`. Rows carry no Open or Edit buttons: Edit, Delete and Mark done live in the read view.
- **`touchpoints/TouchpointListItem`**: a Touchpoints page row. Subject first, then a line with date, type, organisation and who it was with, two lines of notes and `TouchpointActionsSummary` ("1/2 actions done · 1 overdue"); the type shows as a coloured icon. Team avatars hide on phones. `TouchpointTimeline` uses the same summary.
- **`touchpoints/TouchpointViewModal`**: lists the touchpoint's actions in full with `actions/ActionDetailList` (done toggle, title, status badge, due, owner, description).
- **`actions/ActionListItem`**: an action row with an `ActionUrgencyBadge` (Overdue, Due soon within 7 days, or Done, from `actionUrgency` in `src/utils/actionFilters.ts`) and the first line of its description. The Actions page is one list in due order, not urgency groups, so paging covers every row.
- **`actions/ActionUpdates`**: an action's history in its read view: a dotted timeline of notes and done/reopened events, with an "Add update" box for editors (`useActionUpdates`).
- **`actions/ActionDialogs`**: the action read view, form and delete confirmation as one block; pages call `openView(action)` and `openForm(id?)` on its ref. Used by the Actions page and `OpenActionsCard`.
- **`actions/OpenActionsCard`**: a person's or organisation's open actions, five a page, with New Action prefilled for that record.
- **`touchpoints/TouchpointPicker`**: a search-as-you-type combobox for linking a touchpoint (`useTouchpointSearch`: debounced, 8 server matches, never the whole list). A chosen touchpoint shows as a field with an × to unlink.
- **`actions/ActionViewModal`**: an action's read view: status, description, owner, due, organisation, people, source touchpoint and who added it, with Delete, Mark done / Reopen and Edit (`ActionFormModal`, which edits title and description).
- **List results row**: the count and any layout toggle sit on one line; `CrmFilterChips` go on their own line below, so adding filters never moves the toggle.
- **`insights/InsightsOverview`, `InsightsActions`, `InsightsPipeline`**: Insights sub-pages built from a row of `AppStatCard`s and `HorizontalBars` cards (most engaged with an Organisations/People `AppSegmented`, top converters by revenue or projects, open by owner, top organisations, top people). `RelationshipCoverCard` switches Owned / Overdue / No owner with an `AppSegmented` showing counts. Each figure's meaning is listed in the PRD (§4.5).
- **Project relationship fields (`src/components/projects/`)**: `ProjectRelationshipFields` is the people (required), our lead, strategic value, tags and custom fields block inside the project create and edit forms; `ProjectRelationshipSummary` shows the same under the project title as one wrapping line of label–value pairs (empty ones hidden), with tag chips and a Single-threaded chip. Custom field rows come from `useCustomFieldRows`, shared with `CustomFieldList`.
- **`people/PlaybookLauncher`**: the "Playbook n/m" button in the person header (sections filled). It opens `PlaybookEditor` in a wide `AppModal` with two columns and a pinned Save bar, closing on save. Closing with unsaved edits asks "Discard changes?" through `AppModal`'s `dirty`; `PlaybookEditor` reports this through `v-model:dirty`.

`AppSidebar` (in `shared/layout/`) shows the version under Sign Out; there is no page footer.

## Patterns

| Need                         | Use                                                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Page title and actions       | `AppPageHeader` inside `AppPageLayout`'s `#header` slot                                                                            |
| Switch view or mode          | `AppSegmented` (few options) or `AppTabs` (sections)                                                                               |
| Choose from a list           | `AppSelect` (one) / `AppSearchableSelect` (many, or long lists)                                                                    |
| Date range filter            | `AppDateRangePicker`                                                                                                               |
| List page toolbar            | One wrapping row under the tabs: search (`min-w-56 flex-1`), view toggle, then filters; no result count (`AppPagination` shows it) |
| Long lists                   | `AppPagination` with `usePagination` (page in the URL)                                                                             |
| KPI or metric                | `AppStatCard`                                                                                                                      |
| Confirm a destructive action | `AppConfirmModal variant="danger"` with a specific verb ("Delete touchpoint")                                                      |
| Edit form in a modal         | `useUnsavedChanges` → `AppModal :dirty`; Cancel calls the slot's `requestClose`                                                    |
| Nothing to show              | `AppEmptyState` with what to do next                                                                                               |
| Loading                      | `AppLoader` inline, `AppLoadingScreen` for a page or panel                                                                         |
| Success or failure feedback  | Toast via `useToastStore`; inline field errors via `AppInput error`                                                                |

### States every view must design for

Loading, empty, error (with a retry or next step), partial data, no permission, and long content (names that overflow, 1 vs 1,000 rows).

### Right-to-left

Use logical utilities only: `ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`, `border-s`/`border-e`, `rounded-s`/`rounded-e`. ESLint (`vue/no-restricted-class`) warns on physical ones. Directional icons (chevrons, arrows) flip with `rtl:rotate-180`.

### Dark mode

Tokens for dark mode exist (`.dark` on the root), but there is no toggle and screens are not yet audited for it. Until they are, don't ship a toggle; when adding colours, define the dark value at the same time.

### Content and voice

- British English, sentence case for headings, buttons and labels ("Log touchpoint", not "Log Touchpoint").
- Buttons say what happens ("Save person"), never "OK" or "Submit".
- Names come from Admin config where a company might call it something else (see [PRD](PRD.md#2-principles)).

## Changing the system

1. Propose the token or component change in the PR description with a before/after screenshot.
2. Update `main.css`, the shared component and this file in the same PR.
3. Check contrast and keyboard behaviour against [Accessibility](ACCESSIBILITY.md).
