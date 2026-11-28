# Proposal: custom fields, scoring per record type, and Insights sub-pages

Status: proposal for review — nothing here is built yet.

## Why

Each Admin list is currently a fixed slot in the code: markets, archetypes, leadership levels, journey stages, touchpoint types and so on. That causes three problems for an open-source app:

- Every install gets every list, whether or not it needs it. Journey stages exist even for a team that doesn't track a journey.
- A company can't add its own dimension, such as "Procurement route" on organisations or "Contract type" on projects, without a developer.
- Insights only report on the lists they were coded for, for example "touchpoints by market".

## The idea: fields, not lists

Admin → **Lists** becomes Admin → **Fields**. A field is a named question you can answer on one or more kinds of record, with its own options.

| Setting               | Meaning                                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Name                  | e.g. "Market", "Archetype", "Procurement route"                                                                                     |
| Type                  | **Single choice**, **Multiple choice**, or **Stage**. A Stage is an ordered single choice that keeps a history and drives a funnel. |
| Applies to            | People, Organisations, Projects or Touchpoints (one or more)                                                                        |
| Options               | Name, colour, icon, order and archive. This is the same editor as today.                                                            |
| Required              | The form won't save without it                                                                                                      |
| Show as filter        | Adds a filter control to that record type's list page                                                                               |
| Show on cards         | Shows the value as a chip on cards and table rows                                                                                   |
| Report in Insights    | Makes the field available to the breakdown and funnel widgets                                                                       |
| Inherit down the tree | Organisations only: sub-units take the parent's value unless they set their own, as market and sector do today                      |

Records store their answers in one map, `fields: { [fieldId]: optionId | optionId[] }`. Field definitions live at `configurations/master/fields/{fieldId}`.

### What stays built in

Some things stay built in because app logic depends on them. They can be renamed but not removed:

- **Organisation unit types.** The tree depends on them.
- **Touchpoint types.** These carry the counters for introductions and meetings.
- **Tags and tag groups.** These carry icons, alerts and featured flags.
- **Playbook sections.** These are prompts, not values.
- **Locations and sectors**, as agreed. They now sit next to each other in Admin, and Roles sits next to Staff.
- **Project statuses** (Lead → Quoting → With Client → Active → Closed). Quotes, capacity and the pipeline all depend on them.

### What becomes a field

These become ordinary fields, seeded as examples that a company can rename or delete:

- Markets, archetypes and leadership levels become single-choice fields.
- Journey stage becomes a **Stage** field on People.
- Optionally, a **Pursuit stage** field on Projects (Target → Emerging → Pursued). This gives back the finer pre-sale stages that the opportunity merge folded into "Lead".

### Generic screens

- **Forms** show every field that applies to the record type, under a "Details" group.
- **Filter bars** add a control for each "Show as filter" field. Filters stay URL-synced, as they are now.
- **Cards and tables** show "Show on cards" fields as chips.

## Reporting

Insights widgets read the field settings instead of hard-coded lists:

- **Breakdown.** Pick a record type, a field and a measure (count, pipeline value, revenue, or touchpoints in the period) and get a bar chart. This replaces the hard-coded "Touchpoints by market" and covers any new field automatically.
- **Funnel.** Pick any Stage field: People → Journey stage today, or Projects → Pursuit stage.
- **Filters.** Any field marked "Show as filter" becomes an Insights filter too.

Each widget's choices are kept in the URL, so a view can be bookmarked or shared.

## Scoring per record type

- Admin → Scoring gets tabs for **People / Organisations / Projects**. Each tab has its own ratings and composite scores with tiers, as today.
- The special "Project value scale" becomes an ordinary rating on Projects.
- **Influence map.** You choose the two axes from any number scores on the same record type, with People as the default.
- **Tier filter.** It filters by the composite you pick. This fixes today's limitation where only the first composite is checked.

## Insights sub-pages

Insights becomes four sub-pages, chosen with a segmented control inside the existing filter card. That avoids adding a second header row. Each sub-page has its own URL, for example `/crm/insights/relationships`, and the filters carry across all four.

| Sub-page          | Contents                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| **Overview**      | KPIs, my relationships, overdue next steps                                                                    |
| **Relationships** | Journey funnel, influence map, relationship cover (people and organisations)                                  |
| **Activity**      | Touchpoints by team member, by type, and by any reportable field; later, a trend over time                    |
| **Pipeline**      | Open pipeline value, influenced projects, single-threaded projects, top organisations by revenue and pipeline |

## Data model sketch

```ts
type RecordType = 'person' | 'organisation' | 'project' | 'touchpoint';

type FieldDefinition = {
  id: string;
  name: string;
  kind: 'single' | 'multi' | 'stage';
  appliesTo: RecordType[];
  options: ConfigItem[]; // name, colour, icon, order, archived
  required?: boolean;
  filterable?: boolean;
  showOnCards?: boolean;
  reportable?: boolean;
  inheritInTree?: boolean; // organisations only
  order: number;
  archived?: boolean;
};

// on Stakeholder, Client, Project, Engagement
fields?: Record<string, string | string[]>;

// stage history becomes generic
type StageHistoryEntry = {
  id: string;
  recordType: RecordType;
  recordId: string;
  fieldId: string;
  fromOptionId?: string;
  toOptionId: string;
  changedAt: string;
  changedBy: string;
  touchpointId?: string;
};
```

All data so far is seed data, so nothing needs migrating: reseed after each phase.

## Suggested phases

Each phase leaves the app working.

1. **Fields foundation.** Field definitions, the Admin editor, storage on records, form and detail display, and automatic filters. Move markets, archetypes and leadership levels across.
2. **Stage fields.** Journey stage becomes a Stage field, stage history becomes generic, and the funnel lets you pick a Stage field. Optionally add a project pursuit stage.
3. **Scoring per record type.** Add the influence-map axis picker, and make the project value score an ordinary rating.
4. **Insights sub-pages** and the generic Breakdown widget.

The Insights sub-page split doesn't depend on the other phases and could be done first on its own.

## Decisions needed

- **One field across several record types?** For example, one "Market" field that applies to people and projects and shares a single option list, or a separate field per record type. Recommendation: one field across types. Reports can then compare like with like, and it keeps what you configure to a minimum.
- **Free text, number or date fields in the first version?** Recommendation: not yet. Choice and Stage fields cover reporting; free text doesn't break down into charts.
