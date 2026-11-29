# AgencyOS: product requirements

Last updated: 2026-11-28 (this round built) (this round built)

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
- **Never lose history.** Values in use are archived, not deleted. Moves and level changes are recorded.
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
- **Roll-ups (built).** Revenue from approved quotes, pipeline value, people, main contacts, touchpoints in the period, last touched, and overdue actions. All include sub-units when asked.
- **Archive and restore (built).** Archived units disappear from pickers; existing links stay.

### 4.2 CRM: people

- **Person record (built).** Name, organisation unit, job title, contact details, primary owner, secondary owners, contact frequency, playbook, connections, links, role history, tags and custom fields.
- **Required levels (built).** **Level of relationship (0–5)** and **Level of importance (0–5)**. Each level can have a name set in Admin (e.g. None, Limited, Reasonable, Good, Excellent, Trusted Advisor), or just show the number. Together they place the person on the influence map.
- **Level history (built).** Every change to either level is recorded: who changed it, when, the old and new values, and the touchpoint if it was changed from one. This replaces journey stages, which have been removed.
- **Card and list views (built).** Cards are the default. Both views show tag icons with names on hover.
- **Archive and restore (built).**

### 4.3 CRM: touchpoints

- **Log a touchpoint (built).** Log from the sidebar, or from any person, organisation or project. Record the date, type, people, our team, related projects, notes, links, and any number of actions.
- **Actions (built).** Each action has its own record: what, a due date, an owner and a done date. Actions logged on a touchpoint are linked to it and follow its organisation and people. Actions can also be added on their own against an organisation or people. A person's next due date comes from their earliest open action.
- **Actions page (built).** A CRM tab with **My actions** (the default) and **All actions**, filtered by status (open, overdue, done, all), owner, organisation and search, and grouped by urgency (overdue, next 7 days, later, done). Actions can be completed, reopened, edited and deleted there or wherever they appear.
- **Relationship changes are not part of a touchpoint.** Levels are changed on the person or organisation itself, and every change is still recorded in its level history.
- **Read view (built).** Click a touchpoint to read it in full. You can add a dated, attributed update without editing the record.
- **Touchpoints list (built).** Search and filter by organisation, type, people, team member, date and tags.

### 4.4 Projects and pipeline

- **Projects (built).** A project runs Lead → Quoting → With Client → Active → Closed (Won / Lost / Cancelled). The same project carries the work from first conversation to delivery.
- **Lead type (built).** While a project is at Lead, it can be marked **Lead** (inbound or identified) or **Pursuit** (actively chased through relationships). The two values can be renamed.
- **Where a project came from (built).** One compact card on the project: the people it came through, the date we got involved, strategic value, our lead, an external reference, tags and custom fields. A project is a project, so it has no touchpoint history or next step of its own; those live on the people and in Actions. A project is **influenced** when we had a touchpoint with one of its people on or before getting involved. It is **single-threaded** when it is still being pursued and relies on one relationship or none.
- **Pipeline in the Projects page (built).** The separate CRM Pipeline tab is removed. The Projects page gains relationship filters (being pursued / won / lost, lead type, influenced, single-threaded, our lead, tags, custom fields) and shows those flags on each project. Pipeline summaries live in Insights → Pipeline, and later on the central dashboard.
- **Quotes, budgets, expenses, resourcing (built).** Unchanged by the CRM work.

### 4.5 Insights

Insights is split into four sub-pages (**built**). Each has its own address, and filters carry across them: organisation scope (with sub-units), internal/external, owner and custom fields.

| Sub-page          | Contents                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview**      | KPIs (people, active relationships, projects identified and influenced, introductions, on-time action completion), my relationships, overdue actions |
| **Relationships** | Influence map (importance × relationship), people by relationship level, relationships that moved up or down in the period, relationship cover       |
| **Activity**      | Touchpoints by team member and by type, a breakdown by any reportable custom field, time to first meeting                                            |
| **Pipeline**      | Pipeline value, Lead vs Pursuit, influenced projects, single-threaded projects, top organisations by revenue, pipeline, people or importance         |

**Relationship cover (built)** lists every owned person or organisation, longest since contact first. It has an "overdue only" switch, so relationships don't lapse when an owner is away.

### 4.6 Admin

- **Fields (built).** Replaces the Lists and Scoring tabs.
  - **System fields**: Tags (with groups, icons, colours and alerts), Touchpoint types (with introduction and meeting counters), Relationship levels and Importance levels (six fixed values whose names you can edit), Lead types, and Playbook sections. Their values can be edited; the fields themselves can't be removed.
  - **Custom fields**: you set a name, single or multiple choice, and which records the field applies to (people, organisations, projects, touchpoints). You can also make it required, a filter, shown on cards, reported in Insights, and (for organisations) inherited down the tree. Values have a name, colour, icon, order and can be archived. The seed includes Market, Archetype and Leadership level as example custom fields.
  - **Rules**: renaming a value updates it everywhere. A field or value in use is archived, not deleted. Changing what a field applies to hides it but keeps stored answers. A field can change from single to multiple choice, but not back while records hold several values.
  - **Tag names** are limited to 20 characters.
- **Settings tab removed (built).** CRM defaults are fixed for now: inactive after 60 days, external reference label "CRM ID", organisation label "Organisation".
- **Teams, Staff, Roles, Locations, Sectors, Permissions (built).** Roles sits next to Staff, and Locations next to Sectors.

### 4.7 Other modules (built, unchanged by this round)

My Data, the Agency dashboard, Resources, Hardware and Leave.

## 5. Data model (target after this round)

| Record                                              | Key fields                                                                                                                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Organisation unit (`clients`)                       | parentId, relationship (top level), status, ownerIds, sectorId, regionId, relationshipLevel, importanceLevel, tagIds, fields, links, archived                                                                |
| Person (`stakeholders`)                             | clientId, fullName, jobTitle, ownerId, supportingOwnerIds, cadence, relationshipLevel, importanceLevel, tagIds, fields, playbook, connections, links, roleHistory, lastTouchpointAt, nextStepDueAt, archived |
| Level change (`levelHistory`)                       | subjectType, subjectId, level (relationship / importance), from, to, changedAt, changedBy                                                                                                                    |
| Touchpoint (`engagements`)                          | clientId, date, typeId, stakeholderIds, internalAttendeeIds, projectIds, notes, links, tagIds, fields                                                                                                        |
| Action (`actions`)                                  | text, dueDate, ownerId, completedAt, touchpointId (optional), clientId, stakeholderIds, createdAt, createdBy                                                                                                 |
| Project (`projects`)                                | clientId, status, closureType, leadTypeId, estimatedBudgetValue, stakeholderIds, involvedAt, strategicValue, leadStaffId, externalRef, tagIds, fields                                                        |
| Custom field (`configurations/master/customFields`) | name, kind (single / multi), appliesTo, required, filterable, showOnCards, reportable, inheritInTree, archived. Its values are stored in their own list                                                      |
| System lists (`configurations/master/{list}`)       | tags, tagGroups, touchpointTypes, relationshipLevels, importanceLevels, leadTypes, playbookSections                                                                                                          |

The sample data is fictional. Resetting the database from the dev overlay reloads it.

## 6. Non-goals for now

- **Read and write permissions** per CRM record, and hardened Firestore rules. These are deferred by agreement and must land before production.
- **Bulk import.** People are added one at a time.
- **Calculated scores, weighted factors and tiers.** Removed in favour of the two levels; custom fields can carry other ratings.
- **Journey stages.** Removed in favour of relationship-level history.

## 7. Roadmap

| Phase      | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Built**  | Organisation tree, people, touchpoints, projects with relationships, relationship cover, reminders, tags with alerts, archive and restore. Added 2026-11-28: relationship and importance levels with history; scoring, journey stages, unit types and the Settings tab removed; Fields admin (system and custom fields); pipeline folded into Projects with Lead type; Insights sub-pages with breakdowns; tag icons on every card; 20-character tag names |
| **Next**   | Feedback from the pilot team on this round                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Future** | Central dashboard (CRM and delivery together); world map of relationships; connectors for other CRM, Monday.com and Excel sources (external IDs as references only); permissions and Firestore rules; email digests of reminders; more custom field types (number, date, text); stage-type custom fields if a journey is needed again; saved Insights views; the review items listed in [features](features.md#known-issues-and-backlog)                   |
