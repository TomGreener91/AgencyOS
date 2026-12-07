// The Insights activity figures, counted with GROUP BY in one query over the stored facts. The
// touchpoints and actions counted are those of the matching people when a people filter is set
// (their ids already narrowed to the scope by the browser), else those in the unit scope, else all.
import { sql, type SQL } from 'drizzle-orm';
import { NO_VALUE } from '@/utils/customFields';
import {
  ENGAGED_LIMIT,
  countedTypeIds,
  withTypeTotals,
  type InsightsActivity,
  type InsightsActivityInput,
} from '@/utils/insightsActivity';
import type { Db } from '../client';
import { idFilter, rowsOf } from '../records/crm';
import { actionInScope, timelineIdsQuery } from './activity';

const inRange = (column: SQL, range: InsightsActivityInput['range']): SQL =>
  sql`${column} between ${range.from}::date and ${range.to}::date`;

/** The ids of the touchpoints counted for the input, dated within its range. */
const touchpointIdsQuery = (input: InsightsActivityInput): SQL => {
  if (input.personIds) {
    return sql`select t.id from touchpoint t
      where ${inRange(sql`t.date`, input.range)} and exists (
        select 1 from touchpoint_person tp
        where tp.touchpoint_id = t.id and ${idFilter(sql`tp.person_id`, input.personIds)})`;
  }
  if (input.scope) {
    const subject = {
      kind: 'unit',
      id: input.scope.unitId,
      includeSubUnits: input.scope.includeSubUnits,
    } as const;
    return sql`select s.id from (${timelineIdsQuery(subject, input.range)}) s`;
  }
  return sql`select t.id from touchpoint t where ${inRange(sql`t.date`, input.range)}`;
};

/** Keeps the actions counted for the input: the people's, or those in the scope. */
const actionFilter = (input: InsightsActivityInput): SQL => {
  if (input.personIds) {
    return sql`exists (
      select 1 from action_person ap
      where ap.action_id = a.id and ${idFilter(sql`ap.person_id`, input.personIds)})`;
  }
  return input.scope ? actionInScope(input.scope) : sql`true`;
};

type FigureRow = {
  kind: 'type' | 'staff' | 'field' | 'steps' | 'owner' | 'soon' | 'person' | 'organisation';
  key: string | null;
  option_id: string | null;
  n: number;
  m: number;
};

/**
 * Every figure in one query, one row per group:
 * - `type`: touchpoints per type id (`key`, null when untyped).
 * - `staff`: per listed staff member who attended, touchpoints (`n`) and introductions (`m`).
 * - `field`: touchpoints per field and option, with a null option for no answer. A touchpoint's
 *   answer is its people's; failing that its organisation's own, or, when the field inherits, its
 *   nearest ancestor's that has one. Only fields people or organisations answer are counted.
 * - `steps`: actions due in the range (`n`) and done on time (`m`), the completion day read in UTC
 *   as `isCompletedOnTime` reads it.
 * - `owner`: open actions per owner today (`n`), and those overdue (`m`); `soon`: open actions due
 *   today or in the next 7 days.
 * - `person` / `organisation`: the most touchpoints per person (of the matching people under a
 *   people filter) and per organisation, busiest first, ties by id.
 */
const figuresQuery = (input: InsightsActivityInput): SQL => {
  const fieldIds = input.fields.map((f) => f.id);
  return sql`
  with recursive counted as (
    select t.id, t.organisation_id, t.type_id from touchpoint t
    where t.id in (${touchpointIdsQuery(input)})
  ),
  field as (
    select f.id, f.inherit_in_tree from custom_field f
    where ${idFilter(sql`f.id`, fieldIds)}
      and f.applies_to && array['person', 'organisation']::text[]
  ),
  chain(organisation_id, ancestor_id, depth) as (
    select distinct organisation_id, organisation_id, 0 from counted
    union all
    select c.organisation_id, o.parent_id, c.depth + 1
    from chain c
    join organisation o on o.id = c.ancestor_id
    where o.parent_id is not null
  ) cycle ancestor_id set is_cycle using path,
  organisation_answers as (
    select c.organisation_id, f.id as field_id, c.depth, a.option_id
    from chain c
    join organisation_field_answer a on a.record_id = c.ancestor_id
    join custom_field_option opt on opt.id = a.option_id
    join field f on f.id = opt.field_id
    where not c.is_cycle and (c.depth = 0 or f.inherit_in_tree)
  ),
  nearest as (
    select organisation_id, field_id, min(depth) as depth
    from organisation_answers group by organisation_id, field_id
  ),
  from_people as (
    select distinct t.id as touchpoint_id, f.id as field_id, a.option_id
    from counted t
    join touchpoint_person tp on tp.touchpoint_id = t.id
    join person_field_answer a on a.record_id = tp.person_id
    join custom_field_option opt on opt.id = a.option_id
    join field f on f.id = opt.field_id
  ),
  answers as (
    select touchpoint_id, field_id, option_id from from_people
    union
    select t.id, oa.field_id, oa.option_id
    from counted t
    join nearest n on n.organisation_id = t.organisation_id
    join organisation_answers oa
      on oa.organisation_id = n.organisation_id
      and oa.field_id = n.field_id and oa.depth = n.depth
    where not exists (
      select 1 from from_people p where p.touchpoint_id = t.id and p.field_id = n.field_id
    )
  )
  select 'type' as kind, t.type_id as key, null::text as option_id, count(*)::int as n, 0 as m
  from counted t group by t.type_id
  union all
  select 'staff', ts.staff_id, null, count(*)::int,
    (count(*) filter (where ${idFilter(sql`t.type_id`, input.introductionTypeIds)}))::int
  from counted t
  join touchpoint_staff ts on ts.touchpoint_id = t.id
  where ${idFilter(sql`ts.staff_id`, input.staffIds)}
  group by ts.staff_id
  union all
  select 'field', field_id, option_id, count(*)::int, 0
  from answers group by field_id, option_id
  union all
  select 'field', f.id, null, count(*)::int, 0
  from field f cross join counted t
  where not exists (select 1 from answers a where a.touchpoint_id = t.id and a.field_id = f.id)
  group by f.id
  union all
  select 'steps', null, null, count(*)::int,
    (count(*) filter (where (a.completed_at at time zone 'UTC')::date <= a.due_date))::int
  from action a
  where ${inRange(sql`a.due_date`, input.range)} and ${actionFilter(input)}
  union all
  select 'owner', a.owner_id, null, count(*)::int,
    (count(*) filter (where a.due_date < ${input.today}::date))::int
  from action a
  where a.completed_at is null and ${actionFilter(input)}
  group by a.owner_id
  union all
  select 'soon', null, null, count(*)::int, 0
  from action a
  where a.completed_at is null and ${actionFilter(input)}
    and a.due_date between ${input.today}::date and ${input.today}::date + 7
  union all
  select * from (
    select 'person', tp.person_id, null::text, count(*)::int, 0
    from counted t join touchpoint_person tp on tp.touchpoint_id = t.id
    where ${input.personIds ? idFilter(sql`tp.person_id`, input.personIds) : sql`true`}
    group by tp.person_id
    order by count(*) desc, tp.person_id collate "C"
    limit ${ENGAGED_LIMIT}
  ) top_people
  union all
  select * from (
    select 'organisation', t.organisation_id, null::text, count(*)::int, 0
    from counted t where t.organisation_id is not null
    group by t.organisation_id
    order by count(*) desc, t.organisation_id collate "C"
    limit ${ENGAGED_LIMIT}
  ) top_organisations`;
};

const optionKey = (fieldId: string, optionId: string | null): string =>
  `${fieldId}\u0000${optionId ?? ''}`;

/**
 * Counts the Insights activity figures for one set of filters and period, exactly: every touchpoint
 * and next step is counted in SQL. Zero counts are left out.
 */
export async function insightsActivity(
  db: Db,
  input: InsightsActivityInput,
): Promise<InsightsActivity> {
  const rows = await rowsOf<FigureRow>(db, figuresQuery(input));

  const perType = new Map<string | null, number>();
  const byStaff: InsightsActivity['byStaff'] = {};
  const perOption = new Map<string, number>();
  let steps: InsightsActivity['steps'] = { due: 0, onTime: 0 };
  const actionsByOwner: InsightsActivity['openActions']['byOwner'] = {};
  let dueSoon = 0;
  const engaged: InsightsActivity['engaged'] = { people: [], organisations: [] };
  for (const r of rows) {
    if (r.kind === 'type') perType.set(r.key, r.n);
    else if (r.kind === 'staff' && r.key) byStaff[r.key] = { touchpoints: r.n, introductions: r.m };
    else if (r.kind === 'field' && r.key) perOption.set(optionKey(r.key, r.option_id), r.n);
    else if (r.kind === 'steps') steps = { due: r.n, onTime: r.m };
    else if (r.kind === 'owner' && r.key) actionsByOwner[r.key] = { open: r.n, overdue: r.m };
    else if (r.kind === 'soon') dueSoon = r.n;
    else if (r.kind === 'person' && r.key) engaged.people.push({ id: r.key, touchpoints: r.n });
    else if (r.kind === 'organisation' && r.key)
      engaged.organisations.push({ id: r.key, touchpoints: r.n });
  }
  const byBusiest = (a: { id: string; touchpoints: number }, b: typeof a): number =>
    b.touchpoints - a.touchpoints || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  engaged.people.sort(byBusiest);
  engaged.organisations.sort(byBusiest);

  const byType: Record<string, number> = {};
  for (const id of countedTypeIds(input)) {
    const n = perType.get(id) ?? 0;
    if (n > 0) byType[id] = n;
  }
  const total = [...perType.values()].reduce((sum, n) => sum + n, 0);

  const byField: InsightsActivity['byField'] = {};
  for (const field of input.fields) {
    const counts: Record<string, number> = {};
    for (const value of field.values) {
      const n = perOption.get(optionKey(field.id, value)) ?? 0;
      if (n > 0) counts[value] = n;
    }
    const none = perOption.get(optionKey(field.id, null)) ?? 0;
    if (none > 0) counts[NO_VALUE] = none;
    byField[field.id] = counts;
  }

  return {
    ...withTypeTotals(total, byType, input.introductionTypeIds),
    byStaff,
    byField,
    steps,
    openActions: { byOwner: actionsByOwner, dueSoon },
    engaged,
  };
}
