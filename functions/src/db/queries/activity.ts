// CRM activity reads: timelines, counts and overdue lists, answered from the stored facts.
// A record's units are its organisation and its people's organisations (the rule `scopeFieldsFor`
// encoded); a unit's scope with sub-units is every record with a unit in its subtree.
import { sql, type SQL } from 'drizzle-orm';
import type { ActionItem, Touchpoint } from '@/types';
import {
  INSIGHTS_OVERDUE_CAP,
  OWN_OVERDUE_CAP,
  type TimelineCursor,
  type TimelineSubject,
} from '@/utils/crmActivity';
import type { Db } from '../client';
import { loadActionsWhere, loadTouchpoints } from '../records/activity';
import { idFilter, rowsOf } from '../records/crm';

/** A unit and, when asked, its sub-units: the scope of an overdue count or list. */
export type UnitScope = { unitId: string; includeSubUnits: boolean };

/**
 * An organisation and every unit under it (archived ones included) as a one-column subquery. The
 * `cycle` clause stops the walk at a unit already on the path, so a parent loop ends the query.
 */
export const unitSubtree = (organisationId: string): SQL => sql`(
  with recursive subtree(id) as (
    select id from organisation where id = ${organisationId}
    union all
    select o.id from organisation o join subtree s on o.parent_id = s.id
  ) cycle id set is_cycle using path
  select id from subtree where not is_cycle
)`;

/** Keeps rows whose `column` is the unit, or any unit in its subtree when sub-units are included. */
const inScope = (column: SQL, scope: UnitScope): SQL =>
  scope.includeSubUnits
    ? sql`${column} in ${unitSubtree(scope.unitId)}`
    : sql`${column} = ${scope.unitId}`;

const inRange = (range?: { from: string; to: string }): SQL =>
  range ? sql`and t.date between ${range.from}::date and ${range.to}::date` : sql``;

/**
 * The ids and dates of a subject's touchpoints: a person's own, or a unit's, logged against a unit
 * in scope or involving a person who belongs to one.
 */
export const timelineIdsQuery = (
  subject: TimelineSubject,
  range?: { from: string; to: string },
): SQL => {
  if (subject.kind === 'person') {
    return sql`
      select t.id, t.date from touchpoint_person tp
      join touchpoint t on t.id = tp.touchpoint_id
      where tp.person_id = ${subject.id} ${inRange(range)}`;
  }
  const scope = { unitId: subject.id, includeSubUnits: subject.includeSubUnits };
  return sql`
    select t.id, t.date from touchpoint t
    where ${inScope(sql`t.organisation_id`, scope)} ${inRange(range)}
    union
    select t.id, t.date from person p
    join touchpoint_person tp on tp.person_id = p.id
    join touchpoint t on t.id = tp.touchpoint_id
    where ${inScope(sql`p.organisation_id`, scope)} ${inRange(range)}`;
};

/** Reads one page of a subject's touchpoints, newest first (date, then id), plus the next page's cursor. */
export async function timelinePage(
  db: Db,
  subject: TimelineSubject,
  opts: { pageSize: number; after?: TimelineCursor },
): Promise<{ items: Touchpoint[]; next?: TimelineCursor }> {
  const { after } = opts;
  const rows = await rowsOf<{ id: string; date: string }>(
    db,
    sql`select m.id, m.date::text as date from (${timelineIdsQuery(subject)}) m
      ${after ? sql`where (m.date, m.id) < (${after.date}::date, ${after.id})` : sql``}
      order by m.date desc, m.id desc
      limit ${opts.pageSize + 1}`,
  );
  const pageIds = rows.slice(0, opts.pageSize).map((r) => r.id);
  const byId = new Map((await loadTouchpoints(db, pageIds)).map((e) => [e.id, e]));
  const items = pageIds.flatMap((id) => byId.get(id) ?? []);
  const last = items.at(-1);
  return rows.length > opts.pageSize && last
    ? { items, next: { date: last.date, id: last.id } }
    : { items };
}

const count = async (db: Db, query: SQL): Promise<number> => {
  const [row] = await rowsOf<{ count: number }>(db, query);
  return row?.count ?? 0;
};

/** Counts a subject's touchpoints, optionally only those dated within `range` (inclusive). */
export const countTimeline = (
  db: Db,
  subject: TimelineSubject,
  range?: { from: string; to: string },
): Promise<number> =>
  count(db, sql`select count(*)::int as count from (${timelineIdsQuery(subject, range)}) m`);

/** Keeps actions in a unit's scope: its own organisation, or one of its people's, is in scope. */
export const actionInScope = (scope: UnitScope): SQL => sql`a.id in (
  select id from action where ${inScope(sql`organisation_id`, scope)}
  union
  select ap.action_id from person p
  join action_person ap on ap.person_id = p.id
  where ${inScope(sql`p.organisation_id`, scope)}
)`;

/** Open actions due before `today`, within a scope and for one owner when given. */
const overdueFilter = (today: string, scope?: UnitScope, ownerId?: string): SQL => sql`
  a.completed_at is null and a.due_date < ${today}::date
  ${scope ? sql`and ${actionInScope(scope)}` : sql``}
  ${ownerId === undefined ? sql`` : sql`and a.owner_id = ${ownerId}`}`;

/** The overdue actions query, earliest due first (then by id), capped when `cap` is given. */
export const overdueActionsQuery = (
  today: string,
  scope?: UnitScope,
  ownerId?: string,
  cap?: number,
): SQL =>
  sql`select a.id from action a where ${overdueFilter(today, scope, ownerId)}
    order by a.due_date, a.id ${cap === undefined ? sql`` : sql`limit ${cap}`}`;

const overdueList = async (
  db: Db,
  today: string,
  cap: number,
  scope?: UnitScope,
  ownerId?: string,
): Promise<ActionItem[]> =>
  loadActionsWhere(
    db,
    sql`a.id in (${overdueActionsQuery(today, scope, ownerId, cap)})`,
    sql`order by a.due_date, a.id`,
  );

const countOverdue = (db: Db, today: string, scope?: UnitScope, ownerId?: string) =>
  count(
    db,
    sql`select count(*)::int as count from action a where ${overdueFilter(today, scope, ownerId)}`,
  );

/** Counts the open actions due before `today` within a unit (and its sub-units when asked). */
export const countOpenOverdueActions = (db: Db, scope: UnitScope, today: string): Promise<number> =>
  countOverdue(db, today, scope);

/**
 * The open actions due before `today`, earliest first, within a unit when given: one more than the
 * Insights cap, so the caller can tell the list was cut, plus the count of them all.
 */
export async function overdueActions(
  db: Db,
  today: string,
  scope?: UnitScope,
): Promise<{ items: ActionItem[]; total: number }> {
  const [items, total] = await Promise.all([
    overdueList(db, today, INSIGHTS_OVERDUE_CAP + 1, scope),
    countOverdue(db, today, scope),
  ]);
  return { items, total };
}

/** One staff member's open actions due before `today`, earliest first, at most `OWN_OVERDUE_CAP`. */
export const ownOverdueActions = (db: Db, staffId: string, today: string): Promise<ActionItem[]> =>
  overdueList(db, today, OWN_OVERDUE_CAP, undefined, staffId);

/** Counts one staff member's open actions. */
export const countOwnOpenActions = (db: Db, staffId: string): Promise<number> =>
  count(
    db,
    sql`select count(*)::int as count from action a
      where a.owner_id = ${staffId} and a.completed_at is null`,
  );

/** Counts one staff member's open actions due before `today`. */
export const countOwnOverdueActions = (db: Db, staffId: string, today: string): Promise<number> =>
  countOverdue(db, today, undefined, staffId);

/** Every action linked to the given touchpoints, by due date then id. */
export const actionsForTouchpoints = (db: Db, ids: readonly string[]): Promise<ActionItem[]> =>
  loadActionsWhere(db, idFilter(sql`a.touchpoint_id`, ids), sql`order by a.due_date, a.id`);

/** Counts the touchpoints that answer a custom field, and those holding more than one of its options. */
export async function countFieldUsage(
  db: Db,
  fieldId: string,
): Promise<{ records: number; multiValued: number }> {
  const [row] = await rowsOf<{ records: number; multi_valued: number }>(
    db,
    sql`select count(*)::int as records, (count(*) filter (where answers > 1))::int as multi_valued
      from (
        select a.record_id, count(*) as answers
        from custom_field_option o
        join touchpoint_field_answer a on a.option_id = o.id
        where o.field_id = ${fieldId}
        group by a.record_id
      ) answered`,
  );
  return { records: row?.records ?? 0, multiValued: row?.multi_valued ?? 0 };
}
