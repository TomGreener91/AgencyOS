// The CRM's hard queries, each answered from the stored facts at read time: no derived fields.
import { sql } from 'drizzle-orm';
import type { Db } from '../client';

type Rows<T> = { rows: T[] };

// Both drivers (node-postgres and PGlite) return the rows of a raw query on `rows`.
const rowsOf = async <T>(db: Db, query: ReturnType<typeof sql>): Promise<T[]> => {
  const result: unknown = await db.execute(query);
  return (result as Rows<T>).rows;
};

/** An organisation and every unit under it, archived ones included. */
const subtree = (organisationId: string) => sql`
  subtree(id) as (
    select id from organisation where id = ${organisationId}
    union all
    select o.id from organisation o join subtree s on o.parent_id = s.id
  )`;

export type ActivityPage = {
  touchpoints: Array<{ id: string; date: string; subject: string; organisationId: string }>;
  total: number;
  /** Pass back to get the next page; absent on the last page. */
  next?: { date: string; id: string };
};

/**
 * One page of an organisation's touchpoints, sub-units included: those logged against a unit in it,
 * or involving a person who belongs to one. Newest first, paged by (date, id).
 */
export async function organisationActivity(
  db: Db,
  input: {
    organisationId: string;
    from?: string;
    to?: string;
    limit: number;
    after?: { date: string; id: string };
  },
): Promise<ActivityPage> {
  const matched = sql`
    with recursive ${subtree(input.organisationId)},
    matched as (
      select t.id, t.date, t.subject, t.organisation_id
      from touchpoint t
      where (
          t.organisation_id in (select id from subtree)
          or exists (
            select 1 from touchpoint_person tp
            join person p on p.id = tp.person_id
            where tp.touchpoint_id = t.id and p.organisation_id in (select id from subtree)
          )
        )
        and (${input.from ?? null}::date is null or t.date >= ${input.from ?? null}::date)
        and (${input.to ?? null}::date is null or t.date <= ${input.to ?? null}::date)
    )`;
  const after = input.after;
  const [page, [count]] = await Promise.all([
    rowsOf<{ id: string; date: string; subject: string; organisation_id: string }>(
      db,
      sql`${matched}
        select id, date::text as date, subject, organisation_id from matched
        ${after ? sql`where (date, id) < (${after.date}::date, ${after.id})` : sql``}
        order by date desc, id desc
        limit ${input.limit + 1}`,
    ),
    rowsOf<{ total: number }>(db, sql`${matched} select count(*)::int as total from matched`),
  ]);
  const touchpoints = page.slice(0, input.limit).map((r) => ({
    id: r.id,
    date: r.date,
    subject: r.subject,
    organisationId: r.organisation_id,
  }));
  const last = touchpoints.at(-1);
  return {
    touchpoints,
    total: count?.total ?? 0,
    ...(page.length > input.limit && last ? { next: { date: last.date, id: last.id } } : {}),
  };
}

/**
 * Touchpoints in a period per option of a custom field, with `null` for no answer. A touchpoint's
 * answer is its people's; failing that its organisation's, inherited from the nearest ancestor
 * when the field says so. A touchpoint counts once for each option it has.
 */
export async function fieldBreakdown(
  db: Db,
  input: { fieldId: string; from: string; to: string },
): Promise<Array<{ optionId: string | null; touchpoints: number }>> {
  const rows = await rowsOf<{ option_id: string | null; touchpoints: number }>(
    db,
    sql`
    with recursive field as (
      select id, inherit_in_tree from custom_field where id = ${input.fieldId}
    ),
    chain(organisation_id, ancestor_id, depth) as (
      select id, id, 0 from organisation
      union all
      select c.organisation_id, o.parent_id, c.depth + 1
      from chain c
      join organisation o on o.id = c.ancestor_id
      where o.parent_id is not null and (select inherit_in_tree from field)
    ),
    organisation_answers as (
      select c.organisation_id, c.depth, a.option_id
      from chain c
      join organisation_field_answer a on a.record_id = c.ancestor_id
      join custom_field_option o on o.id = a.option_id and o.field_id = ${input.fieldId}
    ),
    nearest as (
      select organisation_id, min(depth) as depth from organisation_answers group by organisation_id
    ),
    in_period as (
      select id, organisation_id from touchpoint
      where date between ${input.from}::date and ${input.to}::date
    ),
    from_people as (
      select distinct t.id as touchpoint_id, a.option_id
      from in_period t
      join touchpoint_person tp on tp.touchpoint_id = t.id
      join person_field_answer a on a.record_id = tp.person_id
      join custom_field_option o on o.id = a.option_id and o.field_id = ${input.fieldId}
    ),
    answers as (
      select touchpoint_id, option_id from from_people
      union
      select t.id, oa.option_id
      from in_period t
      join nearest n on n.organisation_id = t.organisation_id
      join organisation_answers oa on oa.organisation_id = n.organisation_id and oa.depth = n.depth
      where not exists (select 1 from from_people p where p.touchpoint_id = t.id)
    )
    select option_id, count(*)::int as touchpoints from answers group by option_id
    union all
    select null, count(*)::int from in_period t
    where not exists (select 1 from answers a where a.touchpoint_id = t.id)
    having count(*) > 0`,
  );
  return rows.map((r) => ({ optionId: r.option_id, touchpoints: r.touchpoints }));
}

export type PersonActivity = {
  id: string;
  fullName: string;
  lastTouchpointAt: string | null;
  nextStepDueAt: string | null;
};

/** People with their last touchpoint and earliest open next step, most recently touched first. */
export async function peopleByLastTouched(
  db: Db,
  input: { limit: number; includeArchived?: boolean },
): Promise<PersonActivity[]> {
  const rows = await rowsOf<{
    id: string;
    full_name: string;
    last_touchpoint_at: string | null;
    next_step_due_at: string | null;
  }>(
    db,
    sql`
    select p.id, p.full_name, last.at as last_touchpoint_at, next.at as next_step_due_at
    from person p
    left join lateral (
      select max(t.date)::text as at
      from touchpoint_person tp join touchpoint t on t.id = tp.touchpoint_id
      where tp.person_id = p.id
    ) last on true
    left join lateral (
      select min(a.due_date)::text as at
      from action_person ap join action a on a.id = ap.action_id
      where ap.person_id = p.id and a.completed_at is null
    ) next on true
    where ${input.includeArchived ?? false} or not p.archived
    order by last.at desc nulls last, p.full_name
    limit ${input.limit}`,
  );
  return rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    lastTouchpointAt: r.last_touchpoint_at,
    nextStepDueAt: r.next_step_due_at,
  }));
}

export type Utilisation = { staffId: string; capacityHours: number; allocatedHours: number };

// Postgres's ISO weekday list for a staff member: their working days, or Monday to Friday.
const workdays = sql`coalesce(nullif(s.working_days, '{}'), '{1,2,3,4,5}'::int[])`;

/**
 * Each staff member's capacity and allocated hours in a period. A working day adds a fifth of the
 * weekly capacity (a quarter for a four-day week) at the rate in effect that day, within their
 * employment. An allocation's hours spread evenly over its working days.
 */
export async function utilisation(
  db: Db,
  input: { from: string; to: string },
): Promise<Utilisation[]> {
  const rows = await rowsOf<{ staff_id: string; capacity_hours: number; allocated_hours: number }>(
    db,
    sql`
    with days as (
      select d::date as day from generate_series(${input.from}::date, ${input.to}::date, interval '1 day') d
    ),
    capacity as (
      select s.id as staff_id,
        coalesce(
          sum(coalesce(rate.weekly_capacity, 40) / cardinality(${workdays})) filter (where days.day is not null),
          0
        )::float8 as hours
      from staff s
      left join days
        on extract(isodow from days.day) = any(${workdays})
        and (s.start_date is null or days.day >= s.start_date)
        and (s.end_date is null or days.day <= s.end_date)
      left join lateral (
        select r.weekly_capacity from staff_rate r
        where r.staff_id = s.id and r.effective_date <= days.day and r.weekly_capacity is not null
        order by r.effective_date desc limit 1
      ) rate on true
      group by s.id
    ),
    allocation_days as (
      select a.id, a.staff_id, a.hours,
        count(*) as total_days,
        count(*) filter (where g.day::date between ${input.from}::date and ${input.to}::date) as period_days
      from allocation a
      join staff s on s.id = a.staff_id
      cross join generate_series(a.start_date, a.end_date, interval '1 day') g(day)
      where extract(isodow from g.day) = any(${workdays})
      group by a.id, a.staff_id, a.hours
    ),
    allocated as (
      select staff_id, sum(hours * period_days / total_days)::float8 as hours
      from allocation_days group by staff_id
    )
    select c.staff_id, c.hours as capacity_hours, coalesce(al.hours, 0)::float8 as allocated_hours
    from capacity c left join allocated al on al.staff_id = c.staff_id
    order by c.staff_id`,
  );
  return rows.map((r) => ({
    staffId: r.staff_id,
    capacityHours: r.capacity_hours,
    allocatedHours: r.allocated_hours,
  }));
}
