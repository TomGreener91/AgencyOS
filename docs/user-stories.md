# AgencyOS: user stories

Grouped by area. Each story has a status (**Built**, **Next**, **Future**) and acceptance criteria.

Roles: **Owner** (any staff member who owns relationships), **Account lead**, **Team lead**, **Leadership**, **Admin**.

## Organisations

**O1. Map an organisation as a tree.** _Built._
As an account lead, I want to record a client as group → company → division → department, so that I can see the whole client and each part of it.

- Units nest to any depth; a unit can't become its own ancestor.
- Internal or external is set at the top level and inherited below.
- People, projects and touchpoints can attach to any unit, and totals can include sub-units.

**O2. See an organisation as a whole.** _Built._
As an account lead, I want one page per unit showing revenue, pipeline, people, main contacts, projects and touchpoints, so that I understand the account at a glance.

- Figures can include or exclude sub-units.
- The page header stays on one line on standard monitors.

**O3. Rate an organisation directly.** _Next._
As an account lead, I want to set an organisation's level of relationship and level of importance (0–5), so that a critical organisation shows as critical even before we know anyone there.

- Both levels are required when creating or editing an organisation.
- Changes are recorded in the organisation's level history.
- Top organisations can be ranked by importance.

**O4. Archive an organisation.** _Built._
As an admin, I want to archive a unit we no longer work with, without losing its history.

- Archived units are hidden from pickers but still visible with "Show archived".

## People

**P1. Record a person.** _Built._
As an owner, I want to add a person to an organisation unit with their role, contact details, owners and contact frequency, so that our knowledge isn't held in one inbox.

- A primary owner, plus any number of secondary owners.
- Moving a person, or changing their job title, adds an entry to their role history.

**P2. Rate a relationship.** _Next._
As an owner, I want to set each person's level of relationship and level of importance (0–5), so that they appear in the right place on the influence map.

- Both are required.
- Level names come from Admin (e.g. "Trusted Advisor"); unnamed levels show the number.
- Every change is recorded with who, when, from and to.

**P3. Browse people as cards or a list.** _Built._
As a team lead, I want cards by default and a list when I need density.

- Cards show tag icons; hovering an icon shows the tag's name.
- Filters include organisation scope, owner, relationship level, importance level, tags and custom fields.

**P4. Capture how I know someone.** _Built._
As an owner, I want to record connections (reports to, influences, introduced by, works with), playbook notes and links.

- The connection form fits the card without overflowing.

**P5. Archive a person.** _Built._
As an owner, I want to archive someone who has left, keeping their history.

## Touchpoints

**T1. Log a touchpoint fast.** _Built._
As an owner, I want to log a meeting or call in under 30 seconds from anywhere, including on mobile.

- Opens from the sidebar, or prefilled from any person, organisation or project page.
- Someone new can be added inline.

**T2. Update a relationship from a touchpoint.** _Dropped._
Levels are changed on the person or organisation itself, which keeps the touchpoint form short. Every change is still recorded in the level history.

**T3. Read a touchpoint without editing it.** _Built._
As anyone, I want to open a touchpoint to read it in full, and add a dated update without opening the edit form.

**T4. Follow up.** _Built._
As an owner, I want to add several actions to a touchpoint, each with a due date and an owner, and to be reminded when mine are overdue.

**T5. See my actions and everyone's.** _Built._
As an owner, I want one place to see my open actions, and as a lead, everyone's, so that nothing agreed in a meeting is forgotten.

- My actions is the default; All actions can be filtered by owner, organisation and status.
- Actions are grouped by overdue, next 7 days, later and done, and can be completed, edited or deleted in place.
- An action can be added on its own, against an organisation or people, without a touchpoint.

## Projects and pipeline

**J1. Pursue work as a project.** _Built._
As an account lead, I want a pursuit to be a project from the start (Lead → Quoting → With Client → Active → Closed), so that pipeline and delivery are one record.

**J2. Mark a Lead as Lead or Pursuit.** _Next._
As an account lead, I want to say whether a Lead came in, or is one we're actively chasing through relationships.

**J3. Record where a project came from.** _Built._
As an account lead, I want to record which people a project came through, when we got involved, its strategic value and our lead, so that we can tell whether relationships influenced the win.

- One compact card on the project; no touchpoint history there, since that lives on the people.
- Influenced and single-threaded flags appear on the project.

**J4. Find at-risk pursuits in the Projects list.** _Next._
As an account lead, I want to filter projects by being pursued / won / lost, lead type, influenced, single-threaded, our lead, tags and custom fields.

- The separate CRM Pipeline tab is removed.

## Insights

**I1. Navigate Insights by topic.** _Next._
As leadership, I want Insights split into Overview, Relationships, Activity and Pipeline, with my filters kept when I switch.

**I2. See where to invest.** _Next._
As leadership, I want an influence map of importance against relationship, so that I can spot people who matter but whom we don't know well.

**I3. See relationships moving.** _Next._
As leadership, I want to see how many relationships moved up or down a level in the period, and how people are spread across levels.

**I4. Break down activity by our own classifications.** _Next._
As a team lead, I want to chart touchpoints, people or pipeline by any custom field we've marked as reportable.

**I5. Keep relationships covered.** _Built._
As a team lead, I want to see every owned person or organisation that is overdue for contact, regardless of owner, so that nothing lapses during leave or after someone leaves.

## Admin

**A1. Manage system fields.** _Next._
As an admin, I want to edit the values of tags, touchpoint types, relationship and importance level names, lead types and playbook sections, knowing these fields can't be deleted by mistake.

**A2. Create custom fields.** _Next._
As an admin, I want to create a field (e.g. "Procurement route"), define its values, and apply it to people, organisations, projects or touchpoints.

- Options: single or multiple choice, required, filter, show on cards, report in Insights, inherit down the organisation tree.
- Fields and values in use are archived, not deleted.

**A3. Keep tag names short.** _Next._
As an admin, I want tag names capped at 20 characters, so that they fit as hover labels and chips.

## Future

**F1. Central dashboard.** As leadership, I want CRM and delivery summaries on one dashboard.

**F2. World map.** As leadership, I want to see relationships and organisations on a map by region.

**F3. Connectors.** As an admin, I want to bring in records from our other CRM, Monday.com and Excel, using their IDs as references only.

**F4. Permissions.** As an admin, I want to control who can see and edit CRM records, enforced in Firestore rules.

**F5. Email digests.** As an owner, I want a weekly email of overdue actions and lapsed relationships.

**F6. Richer custom fields.** As an admin, I want number, date and text fields, and stage fields with history if we need a journey again.
