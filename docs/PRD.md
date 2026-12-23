# AgencyOS: product requirements

Last updated: 2026-12-07

The single source for what AgencyOS does and for whom: purpose, principles, users, scope, user stories with acceptance criteria, the feature catalogue, non-functional requirements and the roadmap. Update it in the same commit as any change to a feature's scope or status.

## 1. Purpose

AgencyOS is an operating system for a professional-services organisation: one place to run its people, work and relationships. It covers:

- **Delivery**: projects, quotes, budgets, resourcing and capacity.
- **People operations**: staff, teams, leave and hardware.
- **Relationships (CRM)**: who we know, how well, how much they matter, and whether that turns into work.

The CRM is the current focus. It comes from a pilot that asked three questions:

1. Who are the people and organisations that matter to us?
2. How strong are our relationships with them, and who owns each one?
3. Do those relationships lead to work, and where are the gaps?

AgencyOS is being prepared for **open-source release**. Anything one company would set differently from another must be configurable in Admin, not hard-coded.

## 2. Principles

- **Configurable over hard-coded.** Company-specific values (markets, risk categories, touchpoint types, level names, custom classifications) live in Admin. Generic workflow terms may stay fixed: project statuses, contact frequencies, internal/external.
- **System fields vs custom fields.** A few fields always exist because the app's logic depends on them. Their values are editable, but the fields can't be removed. Everything else is a custom field that a company can create, change, archive or delete.
- **Records are linked, not duplicated.** A person belongs to one organisation unit. Projects and touchpoints can sit at any level of an organisation tree, and totals roll up the tree.
- **Never lose links.** Values in use are archived, not deleted, so existing records keep their links. Records store their current state only; level and role history were dropped on 2026-12-01 and may return later as their own tables.
- **Keep the existing look.** New screens follow the app's established page header, card and table patterns.
- **Accessible and calm.** Lucide icons with subtle hover motion (respecting reduced-motion settings), logical CSS properties ready for right-to-left layouts, and colour never used as the only signal.

## 3. Users

| User                                      | What they need                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Relationship owner** (any staff member) | Log touchpoints quickly, see their own relationships and overdue follow-ups, and record how relationships change              |
| **Account or business-development lead**  | See an organisation as a whole: its people, projects, revenue and pipeline. Spot single-threaded projects and gaps in contact |
| **Practice or team lead**                 | See cover across the team, so no relationship lapses when someone leaves or is on leave                                       |
| **Leadership**                            | Understand where relationships are strong, where importance is high but the relationship is weak, and what influenced revenue |
| **Admin**                                 | Configure fields, values, tags and permissions without a developer                                                            |

## 4. Scope by area

### 4.1 CRM: organisations

- **Organisation tree (built).** An unlimited-depth tree of units: group → company → division → department → team. The level is shown by position in the tree; there are no unit types to manage. A unit is **internal** (our own group) or **external**, set at the top level and inherited below.
- **Unit details (built).** Name, status, owners, sector, region, phone, website, headquarters, links and tags. Sector and region are inherited down the tree unless set.
- **Relationship and importance levels (built).** Each organisation has its own **Level of relationship (0–5)** and **Level of importance (0–5)**, both required. They are set directly, not calculated from its people, so a critical organisation shows as critical even before we know anyone there.
- **Roll-ups (built).** Revenue from approved quotes (projects starting in the chosen period, with the all-time total beside it), pipeline value, people, main contacts, touchpoints in the period, last touched, and overdue actions. All include sub-units when asked.
- **Archive and restore (built).** Archived units disappear from pickers; existing links stay.

### 4.2 CRM: people

- **Person record (built).** Name, organisation unit, job title, contact details, primary owner, secondary owners, contact frequency, playbook, connections, links, tags and custom fields.
- **Required levels (built).** **Level of relationship (0–5)** and **Level of importance (0–5)**. Each level can have a name set in Admin (e.g. None, Limited, Reasonable, Good, Excellent, Trusted Advisor), or just show the number. Together they place the person on the influence map.
- **Card and list views (built).** Cards are the default. Both views show tag icons with names on hover.
- **Archive and restore (built).**

### 4.3 CRM: touchpoints

- **Log a touchpoint (built).** Log from the sidebar, or from any person, organisation or project. Record the date, type, people, our team, related projects, notes, links, and any number of actions.
- **Actions (built).** Each action has its own record: what, a due date, an owner and a done date. Actions logged on a touchpoint are linked to it and follow its organisation. They start with the touchpoint's people, which are then the action's own: narrow them, or add someone who wasn't there, and later touchpoint edits leave them alone. Actions can also be added on their own against an organisation or people. A person's next due date comes from their earliest open action.
- **Actions page (built).** A CRM tab with **My actions** (the default) and **All actions**, filtered by status (open, overdue, done, all), owner, organisation and search, and shown as one list in due order, each row flagged Overdue, Due soon (next 7 days) or Done. An action has a title and an optional description; clicking a row opens a read view with Edit, Delete and Mark done. Touchpoint rows show "x/y actions done" and the touchpoint's view lists them in full. Each action keeps a history: notes anyone with touchpoint access adds, plus who completed or reopened it and when. The action form can link an action to a touchpoint by searching for it (the server returns 8 matches at a time); a linked action takes the touchpoint's organisation and starts with its people. Person and organisation pages show an **Open actions** card (5 a page, with New Action prefilled for that record). Actions can be completed, reopened, edited and deleted there or wherever they appear.
- **Relationship changes are not part of a touchpoint.** Levels are changed on the person or organisation itself.
- **Read view (built).** Click a touchpoint to read it in full, with its actions listed. A touchpoint records one moment, so it has no updates: what happens next is a new touchpoint or an action.
- **Touchpoints list (built).** Search and filter by organisation, type, people, team member, date and tags.

### 4.4 Projects and pipeline

- **Projects (built).** A project runs Lead → Quoting → With Client → Active → Closed (Won / Lost / Cancelled). The same project carries the work from first conversation to delivery. Closing a project from the stage bar asks for its outcome (Won, Lost or Cancelled) and an optional reason, so Insights never has to guess; the outcome can be edited later in the Closeout section.
- **Where a project came from (built).** Part of the project's own details: the people it came through, our lead, strategic value, tags and custom fields are edited in the project's create and edit forms and shown under its title. Every project has an organisation and at least one person: new projects can't be saved without one, and the edit form asks for one on older projects. A project is referred to by its own ID; there is no separate CRM reference and no lead type: a project is a Lead until it is won. A project is a project, so it has no touchpoint history or next step of its own; those live on the people and in Actions. It is **single-threaded** when it is still being pursued and relies on one relationship or none. The "influenced" flag and the "date we got involved" were removed (2026-12-07): with every project linked to the people it came through, nearly every project passed the rule, so it measured data completeness rather than influence.
- **Decided date (built).** The API stamps when a project leaves the pipeline (moves from Lead, Quoting or With Client to Active or Closed), keeps it while it stays decided and clears it if it goes back. Insights uses it for projects won and lost in a period.
- **Pipeline in the Projects page (built).** The separate CRM Pipeline tab is removed. The Projects page gains relationship filters (being pursued / won / lost, single-threaded, our lead, tags, custom fields) and shows those flags on each project. Pipeline summaries live in Insights → Pipeline, and later on the central dashboard.
- **Quotes, budgets, expenses, resourcing (built).** Unchanged by the CRM work.

### 4.5 Insights

Insights is split into five sub-pages (**built**). Each has its own address, and filters carry across them: organisation scope (with sub-units), internal/external, owner and custom fields.

| Sub-page          | Contents                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview**      | Engagement for everyone: people, touchpoints, introductions, going cold; my relationships; most engaged (organisations or people); top converters |
| **Relationships** | Influence map (importance × relationship), people by relationship level, relationship cover                                                       |
| **Activity**      | Touchpoints by team member and by type, a breakdown by any reportable custom field, time to first meeting                                         |
| **Actions**       | Open, overdue, due in 7 days, done on time; open actions by owner; overdue actions                                                                |
| **Pipeline**      | Open, pipeline value, won, win rate; new opportunities, single-threaded; top organisations and top people                                         |

**What each metric means (built).** "In the period" means within the period picked at the top of Insights. Every total, ranking and chart covers that period, except figures that describe how things stand now (people, going cold, open and overdue actions, open projects, pipeline value, single-threaded, the influence map, relationship levels and cover), which say "now". Filters narrow every figure to the matching people and organisations.

| Sub-page | Metric                              | Definition                                                                                                                                                                                                                        |
| -------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview | People                              | People in scope who aren't archived. Subtitle: how many are inside their contact window.                                                                                                                                          |
| Overview | Touchpoints                         | Touchpoints dated in the period.                                                                                                                                                                                                  |
| Overview | Introductions                       | Touchpoints in the period whose type counts as an introduction (set in Admin).                                                                                                                                                    |
| Overview | Going cold                          | People past their contact window (from the cadence settings), or never contacted.                                                                                                                                                 |
| Overview | Most engaged organisations / people | The eight with the most touchpoints in the period, one list at a time. An organisation counts touchpoints logged against it directly.                                                                                             |
| Overview | Top converters                      | The eight active people we won the most work through in the period: by won value (approved quotes, else the estimate) or by won projects, counting projects won in the period. Each won project credits everyone it came through. |
| Activity | Time to first meeting               | Median days from a person's first touchpoint to their first meeting, for people whose first meeting fell in the period.                                                                                                           |
| Actions  | Open actions                        | Actions not marked done, whatever their due date.                                                                                                                                                                                 |
| Actions  | Overdue                             | Open actions whose due date has passed.                                                                                                                                                                                           |
| Actions  | Due in 7 days                       | Open actions due today or in the next seven days.                                                                                                                                                                                 |
| Actions  | Done on time                        | Of the actions due in the period, the share marked done by their due date.                                                                                                                                                        |
| Actions  | Open by owner                       | Open actions per owner, with how many are overdue.                                                                                                                                                                                |
| Pipeline | Open                                | Projects at Lead, Quoting or With Client, now, whenever they were created.                                                                                                                                                        |
| Pipeline | Pipeline value                      | The estimated budget of the open projects. A snapshot of now; the period doesn't change it.                                                                                                                                       |
| Pipeline | Single-threaded                     | Open projects through one active person or none.                                                                                                                                                                                  |
| Pipeline | New opportunities                   | Projects created in the period, with their estimated budget, whatever their status now (open, won or lost).                                                                                                                       |
| Pipeline | Won                                 | Projects that left the pipeline as won (Active, or Closed as Won) in the period, valued at their approved quotes, or their estimate when none is approved.                                                                        |
| Pipeline | Win rate                            | Won ÷ (won + lost) for projects decided in the period. Cancelled projects count for neither.                                                                                                                                      |
| Pipeline | Top organisations                   | Organisations at a chosen level ranked by value won in the period (sub-units included), open pipeline now, people or importance.                                                                                                  |
| Pipeline | Top people                          | People ranked by the value won through them in the period, or by the open pipeline now of the projects that came through them.                                                                                                    |

**Relationship cover (built)** lists every owned person or organisation, longest since contact first. It switches between owned, overdue and no owner (each with its count), so relationships don't lapse when an owner is away and unowned records can be given an owner.

**Main contacts (built)** are chosen and shown on the organisation page only (details card, starred in its people list). The person page, person form and People list no longer show, set or filter by them; the value itself is unchanged.

### 4.6 Admin

- **Fields (built).** Replaces the Lists and Scoring tabs.
  - **System fields**: Tags (with groups, icons, colours and alerts), Touchpoint types (with introduction and meeting counters), Relationship levels and Importance levels (six fixed values whose names you can edit), and Playbook sections. Their values can be edited; the fields themselves can't be removed.
  - **Custom fields**: you set a name, single or multiple choice, and which records the field applies to (people, organisations, projects, touchpoints). You can also make it required, a filter, shown on cards, reported in Insights, and (for organisations) inherited down the tree. Values have a name, colour, icon, order and can be archived. The seed includes Market, Archetype and Leadership level as example custom fields.
  - **Rules**: renaming a value updates it everywhere. A field or value in use is archived, not deleted. Changing what a field applies to hides it but keeps stored answers. A field can change from single to multiple choice, but not back while records hold several values.
  - **Tag names** are limited to 20 characters.
- **Features (built).** Global runtime toggles managed in Admin (`Admin › Features`) in a 3-tier hierarchy (Page → Section/Tab → Metrics & Elements) to turn pages, tabs, individual metrics and page elements on or off for all users, persisted in Postgres without requiring a deploy or fork.
- **Teams, Staff, Roles, Locations, Sectors, Permissions (built).** Roles sits next to Staff, and Locations next to Sectors. Touchpoints & Actions permissions live inside `CRM` (`log_activity`); `My Data` view is always available to every signed-in staff member.

### 4.7 Other modules (built, unchanged by this round)

My Data, the Agency dashboard, Resources, Hardware and Leave.

## 5. User stories

Status: **Built** (in the app), **Next** (agreed for the coming phase), **Future** (wanted, not scheduled), **Dropped** (decided against). Roles: **Owner** (any staff member who owns relationships), **Account lead**, **Team lead**, **Leadership**, **Admin**.

### Organisations

**O1. Map an organisation as a tree.** _Built._ As an account lead, I want to record a client as group → company → division → department, so that I can see the whole client and each part of it.

- Units nest to any depth; a unit can't become its own ancestor.
- Internal or external is set at the top level and inherited below.
- People, projects and touchpoints can attach to any unit, and totals can include sub-units.

**O2. See an organisation as a whole.** _Built._ As an account lead, I want one page per unit showing revenue, pipeline, people, main contacts, projects and touchpoints, so that I understand the account at a glance.

- Figures can include or exclude sub-units, for a chosen period.
- The page header stays on one line on standard monitors.

**O3. Rate an organisation directly.** _Built._ As an account lead, I want to set an organisation's level of relationship and level of importance (0–5), so that a critical organisation shows as critical even before we know anyone there.

- Both levels are required when creating or editing an organisation.
- Top organisations can be ranked by importance.

**O4. Archive an organisation.** _Built._ As an admin, I want to archive a unit we no longer work with, without losing its links.

- Archived units are hidden from pickers but still visible with "Show archived".

### People

**P1. Record a person.** _Built._ As an owner, I want to add a person to an organisation unit with their role, contact details, owners and contact frequency, so that our knowledge isn't held in one inbox.

- A primary owner, plus any number of secondary owners.

**P2. Rate a relationship.** _Built._ As an owner, I want to set each person's level of relationship and level of importance (0–5), so that they appear in the right place on the influence map.

- Both are required.
- Level names come from Admin (e.g. "Trusted Advisor"); unnamed levels show the number.

**P3. Browse people as cards or a list.** _Built._ As a team lead, I want cards by default and a list when I need density.

- Cards show tag icons (or short codes); hovering shows the tag's name or alert.
- Filters include organisation scope, owner, relationship level, importance level, tags and custom fields.

**P4. Capture how I know someone.** _Built._ As an owner, I want to record connections (reports to, influences, introduced by, works with), playbook notes and links.

- The playbook opens in a wide editor and asks before discarding unsaved changes.

**P5. Archive a person.** _Built._ As an owner, I want to archive someone who has left, keeping their links.

### Touchpoints and actions

**T1. Log a touchpoint fast.** _Built._ As an owner, I want to log a meeting or call in under 30 seconds from anywhere, including on mobile.

- Opens from the sidebar, or prefilled from any person, organisation or project page.
- Someone new can be added inline.

**T2. Update a relationship from a touchpoint.** _Dropped._ Levels are changed on the person or organisation itself, which keeps the touchpoint form short.

**T3. Read a touchpoint without editing it.** _Built._ As anyone, I want to open a touchpoint to read it in full, with its actions, without opening the edit form.

**T4. Follow up.** _Built._ As an owner, I want to add several actions to a touchpoint, each with a due date and an owner, and to be reminded when mine are overdue.

**T5. See my actions and everyone's.** _Built._ As an owner, I want one place to see my open actions, and as a lead, everyone's, so that nothing agreed in a meeting is forgotten.

- My actions is the default; All actions can be filtered by owner, organisation and status.
- Actions are grouped by overdue, next 7 days, later and done, and can be completed, edited or deleted in place.
- An action can be added on its own, against an organisation or people, without a touchpoint.

### Projects and pipeline

**J1. Pursue work as a project.** _Built._ As an account lead, I want a pursuit to be a project from the start (Lead → Quoting → With Client → Active → Closed), so that pipeline and delivery are one record.

**J2. Mark a Lead as Lead or Pursuit.** _Dropped._ A project is treated as a Lead until it is won.

**J3. Record where a project came from.** _Built._ As an account lead, I want to record which people a project came through, its strategic value and our lead, so that we can see which relationships bring in work.

- Edited with the project's own details and shown under its title; no touchpoint history there, since that lives on the people.
- At least one person is required; the single-threaded flag appears on the project.

**J4. Find at-risk pursuits in the Projects list.** _Built._ As an account lead, I want to filter projects by being pursued / won / lost, single-threaded, our lead, tags and custom fields.

### Insights

**I1. Navigate Insights by topic.** _Built._ As leadership, I want Insights split into Overview, Relationships, Activity, Actions and Pipeline, with my filters kept when I switch.

**I2. See where to invest.** _Built._ As leadership, I want an influence map of importance against relationship, so that I can spot people who matter but whom we don't know well.

**I3. See relationships moving.** _Dropped (2026-12-01)._ Needs level history, which is no longer stored. People by relationship level is shown instead.

**I4. Break down activity by our own classifications.** _Built._ As a team lead, I want to chart touchpoints by any custom field we've marked as reportable.

**I5. Keep relationships covered.** _Built._ As a team lead, I want to see every owned person or organisation that is overdue for contact, regardless of owner, so that nothing lapses during leave or after someone leaves.

### Admin

**A1. Manage system fields.** _Built._ As an admin, I want to edit the values of tags, touchpoint types, relationship and importance level names and playbook sections, knowing these fields can't be deleted by mistake.

**A2. Create custom fields.** _Built._ As an admin, I want to create a field (e.g. "Framework"), define its values, and apply it to people, organisations, projects or touchpoints.

- Options: single or multiple choice, required, filter, show on cards (as icon or short code), report in Insights, inherit down the organisation tree.
- Fields and values in use are archived, not deleted.

**A3. Keep tag names short.** _Built._ As an admin, I want tag names capped at 20 characters, so that they fit as hover labels and chips.

### Future

- **F1. Central dashboard.** As leadership, I want CRM and delivery summaries on one dashboard.
- **F2. World map.** As leadership, I want to see relationships and organisations on a map by region.
- **F3. Connectors.** As an admin, I want to bring in records from our other CRM, Monday.com and Excel, using their IDs as references only.
- **F4. Record permissions.** As an admin, I want to control who can see and edit individual CRM records, enforced by the API.
- **F5. Email digests.** As an owner, I want a weekly email of overdue actions and lapsed relationships.
- **F6. Richer custom fields.** As an admin, I want number, date and text fields, and stage fields with history if we need a journey again.

## 6. Feature catalogue

### CRM: organisations

| Feature                                                                                                                                  | Status  | Notes                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------- |
| Organisation tree of any depth, internal/external inherited from the top level                                                           | Built   |                                                                         |
| Organisation card grid with a "Structure" tree view, search at any depth                                                                 | Built   |                                                                         |
| Organisation page: roll-up stat cards for a period, projects, touchpoints, people, main contacts, account map, details, sub-units, links | Built   | Revenue counts projects starting in the period, with the all-time total |
| Sector and region inherited down the tree                                                                                                | Built   |                                                                         |
| Archive and restore                                                                                                                      | Built   |                                                                         |
| Level of relationship and level of importance (0–5), set per organisation                                                                | Built   | Required; not calculated from people                                    |
| Organisation unit types                                                                                                                  | Removed | Level shown by tree position                                            |
| Score panel and score history                                                                                                            | Removed | Replaced by the two levels                                              |

### CRM: people

| Feature                                                                                       | Status  | Notes                                  |
| --------------------------------------------------------------------------------------------- | ------- | -------------------------------------- |
| Person record: organisation, title, contacts, primary and secondary owners, contact frequency | Built   |                                        |
| Playbook (wide editor with unsaved-changes guard), connections, links                         | Built   |                                        |
| Person page metrics: linked projects, check-in window, next step, touchpoints in period       | Built   |                                        |
| Cards (default) and list views; card status footer and level summary                          | Built   |                                        |
| Archive and restore                                                                           | Built   |                                        |
| Required level of relationship and level of importance with Admin-defined names               | Built   | Forms the influence map                |
| Level history and role history                                                                | Removed | Dropped 2026-12-01; current state only |
| Journey stages and stage history                                                              | Removed |                                        |
| Tiers from a 4-factor influence score                                                         | Removed |                                        |

### CRM: touchpoints and actions

| Feature                                                       | Status  | Notes                                       |
| ------------------------------------------------------------- | ------- | ------------------------------------------- |
| Quick log from the sidebar or any record, someone-new inline  | Built   |                                             |
| Several actions per touchpoint, each with owner and due date  | Built   | Replaces the single next step               |
| Actions page: My actions / All actions, by status and urgency | Built   | Actions are their own records               |
| Stand-alone actions on an organisation or people              | Built   |                                             |
| Reminders of my overdue actions                               | Built   | Polled every five minutes                   |
| Read-only touchpoint view with its actions                    | Built   |                                             |
| Touchpoints list with filters and search                      | Built   | Paged in the database                       |
| Tags and custom fields on touchpoints                         | Built   |                                             |
| Relationship level changes from a touchpoint                  | Removed | Change levels on the person or organisation |

### Projects and pipeline

| Feature                                                                                                                         | Status  | Notes                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------- |
| Projects from Lead to Closed (Won / Lost / Cancelled) with quotes, budgets, expenses, resourcing                                | Built   |                                                                              |
| Where it came from, in the project's details: the people it came through (required), strategic value, lead, tags, custom fields | Built   | Touchpoint history and next step removed from projects                       |
| Single-threaded flag                                                                                                            | Built   |                                                                              |
| Influenced flag and "date we got involved"                                                                                      | Removed | Nearly every linked project passed; replaced by won, win rate and top people |
| Decided date, stamped when a project leaves the pipeline                                                                        | Built   | Drives won and win rate                                                      |
| Projects page relationship filters and flags                                                                                    | Built   |                                                                              |
| Opportunities as a separate record                                                                                              | Removed | Merged into projects                                                         |
| CRM Pipeline tab                                                                                                                | Removed | Replaced by Projects page filters                                            |
| Lead type (Lead / Pursuit) and external reference (CRM ID)                                                                      | Removed | A project stays a Lead until it is won; use the project ID                   |
| Project value score                                                                                                             | Removed | Use a custom field if needed                                                 |

### Insights

| Feature                                                                     | Status  | Notes                                    |
| --------------------------------------------------------------------------- | ------- | ---------------------------------------- |
| KPIs, activity by team member, overdue actions, top organisations           | Built   |                                          |
| Relationship cover for people and organisations: owned, overdue, no owner   | Built   | Paginated                                |
| Sub-pages: Overview, Relationships, Activity, Actions, Pipeline             | Built   | Filters kept across sub-pages            |
| Most engaged organisations and people                                       | Built   | Top eight by touchpoints in the period   |
| Actions sub-page: open, overdue, due in 7 days, done on time, open by owner | Built   | Overdue actions moved here from Overview |
| New opportunities, won and win rate                                         | Built   | Use the decided date                     |
| Top people by revenue or open pipeline                                      | Built   |                                          |
| Influence map: importance × relationship                                    | Built   | Replaces scoring-model axes              |
| People by relationship level                                                | Built   | Replaces the journey funnel              |
| Relationship movement in the period                                         | Removed | Needs level history                      |
| Breakdown by any reportable custom field                                    | Built   | Replaces "touchpoints by market"         |
| Time to first meeting                                                       | Built   | Median days                              |
| Influenced projects (paginated)                                             | Removed | Influenced flag removed                  |
| Lead vs Pursuit split                                                       | Removed | Lead type removed                        |
| Saved views                                                                 | Future  |                                          |

### Admin

| Feature                                                                                              | Status  | Notes                                                                             |
| ---------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------- |
| Teams, Staff, Roles, Locations, Sectors, Permissions                                                 | Built   | Roles next to Staff; Locations next to Sectors                                    |
| Add staff with a sign-in created by the API                                                          | Built   | Public sign-up is off                                                             |
| Fields: system fields with editable values                                                           | Built   | Tags, touchpoint types, relationship levels, importance levels, playbook sections |
| Fields: custom fields (single/multiple choice, applies to, required, filter, cards, report, inherit) | Built   | Market, Archetype, Leadership level seeded as examples                            |
| Show tags and options on cards as an icon or a short code (up to 3 letters)                          | Built   |                                                                                   |
| Tag names limited to 20 characters                                                                   | Built   |                                                                                   |
| Tag icons on people, organisation and project cards, with names on hover                             | Built   |                                                                                   |
| Lists tab, Scoring tab, Settings tab                                                                 | Removed | Settings use fixed defaults for now                                               |

### Platform

| Feature                                                                                    | Status | Notes                                                                                            |
| ------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------ |
| Postgres behind one API Function, with page and action permissions on every route          | Built  | See [Architecture](ARCHITECTURE.md)                                                              |
| Debug sign-in accounts (dev and UAT, gated by settings)                                    | Built  | Must be off in production                                                                        |
| Dev overlay: reset the database with fictional sample data                                 | Built  | Emulator and local API only                                                                      |
| Local Firebase emulators (`npm run dev`) and a no-emulator local API (`npm run dev:local`) | Built  |                                                                                                  |
| Paginated lists: People, Organisations, Projects, Touchpoints, Actions, timelines          | Built  | 10 touchpoints / 15 actions / 12 cards (`PAGE_SIZE` in `usePagination.ts`); page kept in the URL |
| Every edit window asks "Discard changes?" before closing with unsaved edits                | Built  | ✕, Escape, backdrop and Cancel; `AppModal` `dirty` with `useUnsavedChanges`                      |
| Unit tests (Vitest) and database tests (PGlite)                                            | Built  | See [Testing](TESTING.md)                                                                        |
| Auto-deploy of UAT and production from CI with migrations                                  | Built  |                                                                                                  |
| Per-instance branding from a `branding/` folder: name, icon, colours, fonts, corners       | Built  | See [Architecture](ARCHITECTURE.md)                                                              |
| Tagged releases and a reusable deploy for other instances                                  | Built  | `deploy-instance.yml`                                                                            |
| Change your own password from My Data (email and password sign-ins)                        | Built  | Global toggle `myData.overview.changePassword`                                                   |
| Central dashboard combining CRM and delivery                                               | Future |                                                                                                  |
| World map of relationships                                                                 | Future |                                                                                                  |
| Connectors: other CRM, Monday.com, Excel (external IDs as references)                      | Future |                                                                                                  |
| Per-record CRM permissions                                                                 | Future | Must land before production                                                                      |
| Email digests of reminders                                                                 | Future |                                                                                                  |
| Number, date, text and stage custom field types                                            | Future |                                                                                                  |

## 7. Non-functional requirements

Every feature must meet these, whatever its phase.

| Area                                   | Requirement                                                                                                             | Detail                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Accessibility                          | WCAG 2.2 AA on every screen                                                                                             | [Accessibility](ACCESSIBILITY.md)                        |
| Security                               | OWASP Top 10 (2025) addressed; ASVS 5.0 Level 2 as the verification target                                              | [Security](SECURITY.md)                                  |
| Data protection                        | UK GDPR: data minimisation; personal data erasable on request; production data never copied to other environments       | [Database §11](DATABASE.md#11-data-protection)           |
| Design                                 | Built from the design system's tokens and components; works right-to-left                                               | [Design system](DESIGN_SYSTEM.md)                        |
| Scale                                  | Lists and reports stay fast with thousands of people and tens of thousands of touchpoints; nothing loads activity whole | [Database](DATABASE.md), [Architecture](ARCHITECTURE.md) |
| Performance (target, not yet measured) | Core Web Vitals "good" at p75: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1; API list routes p95 ≤ 500 ms                       | `npm run db:check` for queries                           |
| Browsers                               | Latest two versions of Chrome, Edge, Firefox and Safari; 320 px wide and up                                             | [Accessibility](ACCESSIBILITY.md#testing)                |
| Quality                                | Tested logic, strict types, green CI, health-check grade A–C                                                            | [Testing](TESTING.md), [Code style](CODE_STYLE.md)       |

## 8. Data model

The data lives in Postgres behind the `api` Function: organisations (a tree of units), people, touchpoints, actions, projects and quotes, staff and people operations, plus the configurable lists and custom fields set in Admin. Every table and column is in [Database](DATABASE.md). The sample data is fictional; resetting the database from the dev overlay reloads it.

## 9. Non-goals for now

- **Per-record CRM permissions.** Every API route already checks the caller's page permissions; per-record rules are deferred by agreement and must land before production (see [Security](SECURITY.md#known-gaps)).
- **Bulk import.** People are added one at a time.
- **Calculated scores, weighted factors and tiers.** Removed in favour of the two levels; custom fields can carry other ratings.
- **Journey stages.** Removed in favour of the two levels.
- **Level and role history.** Only current values are stored (dropped 2026-12-01).
- **Configurable CRM behaviour settings.** Fixed defaults for now (inactive after 60 days; organisation label "Organisation").

## 10. Roadmap

| Phase      | Contents                                                                                                                                                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Built**  | Organisation tree, people, touchpoints and actions, projects with relationships, relationship cover, reminders, tags with alerts, archive and restore; relationship and importance levels; Fields admin (system and custom fields, short codes); pipeline folded into Projects; Insights sub-pages; Postgres API with permissions on every route; CI deploys |
| **Next**   | Feedback from the pilot team; the production-readiness gaps in [Security](SECURITY.md#known-gaps) and [Accessibility](ACCESSIBILITY.md#known-gaps)                                                                                                                                                                                                           |
| **Future** | Central dashboard; world map; connectors (other CRM, Monday.com, Excel); per-record permissions; email digests; number, date and text custom fields; stage fields if a journey is needed again; saved Insights views                                                                                                                                         |

## 11. Known issues and backlog

From the CRM code review and the API build. None block the pilot.

- Archived settings values (e.g. a touchpoint type) show their name with no "(archived)" mark.
- A staff directory load that started before a photo upload can finish after it and show the old photo until the next load.
- The organisation picker's search isn't accent-insensitive, and can't match a unit's name together with its parent's.
- The on-time action KPI compares a UTC completion date with a local due date.
- Touchpoint edit and delete use the create/edit permission; there's no separate delete permission.
- Archived sub-units are counted differently on cards, roll-ups and timelines.
- The organisation page's touchpoint count includes touchpoints about its people that were logged against other units.
- Future-dated touchpoints count as the last contact and show as "Today".
- "Today" is fixed when a page loads, so overdue states go stale across midnight.
- CRM global search appears only on list pages.
- Roles with touchpoint access but no CRM access have no menu route to Touchpoints.
- The organisation label isn't pluralised properly.
- Saved links aren't re-checked for safe schemes when shown.
- Leave: `view_reports`, `approve_reports` and `view_department` can read everyone's leave through the API; the page narrows it.
- Sign-in doesn't require a verified email (admins enter each address).
- The custom-field admin loads the CRM store, so an admin without `crm` `view` sees a failed load there.
