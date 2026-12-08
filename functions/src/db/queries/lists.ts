// The Touchpoints and Actions lists: every filter runs in SQL, in the order the browser's own
// `filterTouchpoints` and `filterActions` give, with an id tie-break so a keyset cursor is exact.
//
// Cursors (`ListCursor.sortValue`, built by the query itself so it round-trips exactly):
// - Touchpoints: `<date>|<createdAt>`, e.g. `2026-11-26|2026-11-26T10:00:00.000000Z`
//   (UTC, microseconds), the row's place in date desc, createdAt desc, id desc.
// - Actions: `open|<dueDate>` for an open action (due date asc, then id asc), or
//   `done|<completedAt>` (UTC, microseconds) for a done one (completed desc, then id asc).
//   Open actions come before done ones.
import { sql, type SQL } from 'drizzle-orm';
import type { ActionItem, Touchpoint } from '@/types';
import { searchWords, type ActionFilters } from '@/utils/actionFilters';
import type {
  ActionsPageInput,
  ListCursor,
  ListPage,
  TouchpointsPageInput,
} from '@/utils/listPage';
import type { TouchpointFilters } from '@/utils/touchpointFilters';
import type { Db } from '../client';
import { loadActions, loadTouchpoints } from '../records/activity';
import { idFilter, rowsOf } from '../records/crm';
import { actionInScope, timelineIdsQuery } from './activity';

const DAY = String.raw`\d{4}-\d{2}-\d{2}`;
const STAMP = String.raw`${DAY}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{6}Z`;

/** A touchpoint cursor's sort value: the date key and the UTC creation stamp. */
export const TOUCHPOINT_SORT_VALUE = new RegExp(`^(${DAY})\\|(${STAMP})$`);

/** An action cursor's sort value: `open|` and the due date, or `done|` and the UTC completion stamp. */
export const ACTION_SORT_VALUE = new RegExp(`^(?:open\\|(${DAY})|done\\|(${STAMP}))$`);

/** What an actions list needs beyond its filters: today's date key and the caller, who is "mine". */
export type ActionListContext = { today: string; callerStaffId: string };

const isoStamp = (column: SQL): SQL =>
  sql`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

const dayKey = (column: SQL): SQL => sql`to_char(${column}, 'YYYY-MM-DD')`;

// `normaliseSearchText` strips diacritics; Postgres does the same by decomposing and dropping the
// combining marks, so `cafe` finds `Café`. ILIKE then ignores case.
const COMBINING_MARKS = '[\u0300-\u036f]';

const likePattern = (word: string): string => `%${word.replace(/[\\%_]/g, '\\$&')}%`;

/** Whether `text` contains the (already normalised) search word, read as plain text. */
const containsWord = (text: SQL, word: string): SQL =>
  sql`regexp_replace(normalize(${text}, NFD), ${COMBINING_MARKS}, '', 'g')
    ilike ${likePattern(word)} escape '\\'`;

const allOf = (parts: SQL[]): SQL => (parts.length ? sql.join(parts, sql` and `) : sql`true`);

/** The Touchpoints filters as one predicate over `touchpoint t`, as `matchesTouchpoint` reads them. */
const touchpointFilter = (f: Partial<TouchpointFilters>): SQL => {
  const parts: SQL[] = [];
  if (f.scope) {
    const subject = { kind: 'unit', id: f.scope, includeSubUnits: f.subUnits !== false } as const;
    parts.push(sql`t.id in (select m.id from (${timelineIdsQuery(subject)}) m)`);
  }
  if (f.personIds?.length) {
    parts.push(sql`exists (select 1 from touchpoint_person tp
      where tp.touchpoint_id = t.id and ${idFilter(sql`tp.person_id`, f.personIds)})`);
  }
  if (f.staffIds?.length) {
    parts.push(sql`(${idFilter(sql`t.created_by`, f.staffIds)} or exists (
      select 1 from touchpoint_staff ts
      where ts.touchpoint_id = t.id and ${idFilter(sql`ts.staff_id`, f.staffIds)}))`);
  }
  if (f.typeIds?.length) parts.push(idFilter(sql`coalesce(t.type_id, '')`, f.typeIds));
  if (f.shownProjectIds?.length) {
    parts.push(sql`exists (select 1 from touchpoint_project tj
      where tj.touchpoint_id = t.id and tj.shown
        and ${idFilter(sql`tj.project_id`, f.shownProjectIds)})`);
  }
  if (f.from) parts.push(sql`t.date >= ${f.from}::date`);
  if (f.to) parts.push(sql`t.date <= ${f.to}::date`);
  if (f.openActions) {
    parts.push(sql`exists (select 1 from action a
      where a.touchpoint_id = t.id and a.completed_at is null)`);
  }
  for (const word of searchWords(f.q)) {
    parts.push(containsWord(sql`t.subject || ' ' || t.notes`, word));
  }
  return allOf(parts);
};

const touchpointAfter = (cursor?: ListCursor): SQL => {
  if (!cursor) return sql`true`;
  const [, date, createdAt] = TOUCHPOINT_SORT_VALUE.exec(cursor.sortValue) ?? [];
  if (!date || !createdAt) throw new RangeError('Not a touchpoint list cursor.');
  return sql`(t.date, t.created_at, t.id)
    < (${date}::date, ${createdAt}::timestamptz, ${cursor.id})`;
};

/** One page of touchpoint ids and sort values (at most `limit`), newest first, after `cursor`. */
export const touchpointsPageQuery = (
  f: Partial<TouchpointFilters>,
  limit: number,
  cursor?: ListCursor,
): SQL => sql`
  select t.id, ${dayKey(sql`t.date`)} || '|' || ${isoStamp(sql`t.created_at`)} as sort_value
  from touchpoint t
  where ${touchpointFilter(f)} and ${touchpointAfter(cursor)}
  order by t.date desc, t.created_at desc, t.id desc
  limit ${limit}`;

/** The Actions filters as one predicate over `action a`, as `matchesAction` reads them. */
const actionFilter = (f: Partial<ActionFilters>, ctx: ActionListContext): SQL => {
  const parts: SQL[] = [];
  const status = f.status ?? 'open';
  if (status === 'open') parts.push(sql`a.completed_at is null`);
  if (status === 'done') parts.push(sql`a.completed_at is not null`);
  if (status === 'overdue') {
    parts.push(sql`a.completed_at is null and a.due_date < ${ctx.today}::date`);
  }
  if (f.mine) parts.push(sql`a.owner_id = ${ctx.callerStaffId}`);
  if (f.ownerIds?.length) parts.push(idFilter(sql`a.owner_id`, f.ownerIds));
  if (f.personIds?.length) {
    parts.push(sql`exists (select 1 from action_person ap
      where ap.action_id = a.id and ${idFilter(sql`ap.person_id`, f.personIds)})`);
  }
  if (f.scope) {
    parts.push(actionInScope({ unitId: f.scope, includeSubUnits: f.subUnits !== false }));
  }
  for (const word of searchWords(f.q)) {
    const subject = sql`coalesce(
      (select s.subject from touchpoint s where s.id = a.touchpoint_id), '')`;
    parts.push(sql`(${containsWord(sql`a.text || ' ' || ${subject}`, word)} or exists (
      select 1 from action_person ap join person p on p.id = ap.person_id
      where ap.action_id = a.id and ${containsWord(sql`p.full_name`, word)}))`);
  }
  return allOf(parts);
};

const actionAfter = (cursor?: ListCursor): SQL => {
  if (!cursor) return sql`true`;
  const [, dueDate, completedAt] = ACTION_SORT_VALUE.exec(cursor.sortValue) ?? [];
  if (dueDate) {
    return sql`(a.completed_at is not null
      or (a.due_date, a.id) > (${dueDate}::date, ${cursor.id}))`;
  }
  if (completedAt) {
    return sql`(a.completed_at < ${completedAt}::timestamptz
      or (a.completed_at = ${completedAt}::timestamptz and a.id > ${cursor.id}))`;
  }
  throw new RangeError('Not an action list cursor.');
};

// Open and overdue lists sort only open actions, so they keep the plain (owner,) due date order.
const actionOrder = (status: ActionFilters['status']): SQL => {
  if (status === 'done') return sql`order by a.completed_at desc, a.id`;
  if (status === 'all') {
    return sql`order by a.completed_at is not null,
      case when a.completed_at is null then a.due_date end, a.completed_at desc, a.id`;
  }
  return sql`order by a.due_date, a.id`;
};

/** One page of action ids and sort values (at most `limit`): open by due date, then done, latest first. */
export const actionsPageQuery = (
  f: Partial<ActionFilters>,
  ctx: ActionListContext,
  limit: number,
  cursor?: ListCursor,
): SQL => sql`
  select a.id, case when a.completed_at is null
    then 'open|' || ${dayKey(sql`a.due_date`)}
    else 'done|' || ${isoStamp(sql`a.completed_at`)} end as sort_value
  from action a
  where ${actionFilter(f, ctx)} and ${actionAfter(cursor)}
  ${actionOrder(f.status ?? 'open')}
  limit ${limit}`;

const countOf = async (db: Db, table: SQL, filter: SQL): Promise<number> => {
  const [row] = await rowsOf<{ count: number }>(
    db,
    sql`select count(*)::int as count from ${table} where ${filter}`,
  );
  return row?.count ?? 0;
};

/** Reads one more row than the page, loads the page's records and keeps their order. */
const readPage = async <T extends { id: string }>(
  db: Db,
  query: SQL,
  pageSize: number,
  load: (ids: string[]) => Promise<T[]>,
): Promise<{ items: T[]; nextCursor?: ListCursor }> => {
  const rows = await rowsOf<{ id: string; sort_value: string }>(db, query);
  const pageRows = rows.slice(0, pageSize);
  const byId = new Map((await load(pageRows.map((r) => r.id))).map((r) => [r.id, r]));
  const items = pageRows.flatMap((r) => byId.get(r.id) ?? []);
  const last = pageRows.at(-1);
  return rows.length > pageSize && last
    ? { items, nextCursor: { sortValue: last.sort_value, id: last.id } }
    : { items };
};

/** Serves one page of the Touchpoints list, newest first, with the exact count of every match. */
export async function touchpointsPage(
  db: Db,
  input: TouchpointsPageInput,
): Promise<ListPage<Touchpoint>> {
  const { filters, pageSize, cursor } = input;
  const [page, total] = await Promise.all([
    readPage(db, touchpointsPageQuery(filters, pageSize + 1, cursor), pageSize, (ids) =>
      loadTouchpoints(db, ids),
    ),
    countOf(db, sql`touchpoint t`, touchpointFilter(filters)),
  ]);
  return { ...page, total, truncated: false };
}

/**
 * Serves one page of the Actions list for the caller (who "mine" means, never a browser value):
 * open ones by due date, then done ones latest first, with the exact count of every match.
 */
export async function actionsPage(
  db: Db,
  input: ActionsPageInput & { callerStaffId: string },
): Promise<ListPage<ActionItem>> {
  const { filters, pageSize, cursor } = input;
  const ctx = { today: input.today, callerStaffId: input.callerStaffId };
  const [page, total] = await Promise.all([
    readPage(db, actionsPageQuery(filters, ctx, pageSize + 1, cursor), pageSize, (ids) =>
      loadActions(db, ids),
    ),
    countOf(db, sql`action a`, actionFilter(filters, ctx)),
  ]);
  return { ...page, total, truncated: false };
}
