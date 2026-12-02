// The Touchpoints and Actions lists must give exactly what the browser's own filters give
// (`filterTouchpoints`, `filterActions`) over the same records, page after page. The oracle reads
// the records' scope fields with the browser's rule (`scopeFieldsFor`), and its input is sorted by
// id first so its stable sort breaks ties the way the SQL does: touchpoints by id descending,
// actions by id ascending.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ActionItem, Touchpoint } from '@/types';
import { filterActions, type ActionFilters } from '@/utils/actionFilters';
import { searchWords, type ActionMatchContext } from '@/utils/actionQuery';
import { ancestorIdsFrom, scopeFieldsFor, type ScopeContext } from '@/utils/crmDerived';
import type { ListCursor, ListPage } from '@/utils/queryPlan';
import { normaliseSearchText } from '@/utils/text';
import { filterTouchpoints, type TouchpointFilters } from '@/utils/touchpointFilters';
import type { Db } from '../../src/db/client';
import {
  actionsPage,
  actionsPageQuery,
  touchpointsPage,
  touchpointsPageQuery,
} from '../../src/db/queries/lists';
import { loadActions, loadTouchpoints } from '../../src/db/records/activity';
import { loadOrganisations, loadPeople } from '../../src/db/records/crm';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TODAY = '2026-11-15';
const CALLER = 'st_10';
const PAGE_SIZE = 3;

let db: Db;
let close: () => Promise<void>;
let touchpoints: Touchpoint[];
let actions: ActionItem[];
let names: { id: string; name: string }[];

// Search edge cases: a literal `50%` and `plan_b`, a near miss for each, and an accented word.
const EXTRA_TOUCHPOINTS = [
  { id: 'tp_pct', subject: 'Fees up 50% this year', notes: 'Fallback is plan_b' },
  { id: 'tp_near', subject: 'Fees up 500 this year', notes: 'Fallback is planxb' },
  { id: 'tp_cafe', subject: 'Café catch-up', notes: 'Back\\slash note' },
].map((e) => ({ ...e, date: '2026-11-26', organisationId: 'cl_tech', createdBy: CALLER }));

// Stand-alone actions (one due the same day as seed actions, one overdue for the caller) and two
// completed at the same moment.
const EXTRA_ACTIONS = [
  { id: 'act_l1', text: 'Chase the café invoice', dueDate: '2026-11-20', ownerId: CALLER },
  { id: 'act_l2', text: 'Book the review', dueDate: '2026-11-10', ownerId: CALLER },
  {
    id: 'act_l3',
    text: 'Send the 50% deposit note',
    dueDate: '2026-10-01',
    ownerId: 'st_9',
    completedAt: '2026-10-18T10:00:00.000Z',
  },
  {
    id: 'act_l4',
    text: 'File the notes',
    dueDate: '2026-10-02',
    ownerId: CALLER,
    completedAt: '2026-10-18T10:00:00.000Z',
  },
].map((a) => ({ ...a, createdBy: CALLER }));

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
  await db.insert(t.touchpoint).values(EXTRA_TOUCHPOINTS);
  await db.insert(t.action).values(EXTRA_ACTIONS);
  await db.insert(t.actionPerson).values({ actionId: 'act_l2', personId: 'pp_riv_1' });

  const [loadedTouchpoints, loadedActions, people, organisations] = await Promise.all([
    loadTouchpoints(db),
    loadActions(db),
    loadPeople(db),
    loadOrganisations(db),
  ]);
  const personUnit = new Map(people.map((p) => [p.id, p.organisationId]));
  const parents = new Map(organisations.map((o) => [o.id, o.parentId]));
  const scope: ScopeContext = {
    personUnit: (id) => personUnit.get(id),
    ancestorIds: (unit) => ancestorIdsFrom(parents, unit),
  };
  touchpoints = loadedTouchpoints
    .map((e) => ({ ...e, ...scopeFieldsFor(e, scope) }))
    .sort((a, b) => b.id.localeCompare(a.id));
  actions = loadedActions
    .map((a) => ({ ...a, ...scopeFieldsFor(a, scope) }))
    .sort((a, b) => a.id.localeCompare(b.id));
  names = people.map((p) => ({ id: p.id, name: normaliseSearchText(p.fullName) }));
}, 60_000);
afterAll(() => close());

/** The records as the API serves them: without the scope fields only the oracle reads. */
const served = <T extends { scopeIds?: string[]; unitIds?: string[] }>(records: T[]) =>
  records.map(({ scopeIds: _scope, unitIds: _units, ...rest }) => rest);

/** What the browser's `matchesAction` needs: today, the caller and, per word, the people named so. */
const actionContext = (f: Partial<ActionFilters>): ActionMatchContext => ({
  today: TODAY,
  staffId: CALLER,
  nameMatches: searchWords(f.q).map((word) =>
    names.filter((p) => p.name.includes(word)).map((p) => p.id),
  ),
});

/** Reads every page from the start, checking each page's size, total and truncation. */
const readAll = async <T>(read: (cursor?: ListCursor) => Promise<ListPage<T>>) => {
  const items: T[] = [];
  const totals = new Set<number | undefined>();
  let cursor: ListCursor | undefined;
  do {
    const page = await read(cursor);
    expect(page.items.length).toBeLessThanOrEqual(PAGE_SIZE);
    expect(page.truncated).toBe(false);
    totals.add(page.total);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return { items, totals: [...totals] };
};

const TOUCHPOINT_CASES: [string, Partial<TouchpointFilters>][] = [
  ['no filters', {}],
  ['the page defaults', { subUnits: true }],
  ['a scope with its sub-units', { scope: 'cl_acme' }],
  ['a scope reached through people', { scope: 'cl_riverside', subUnits: true }],
  ['a unit on its own', { scope: 'cl_acme_uk_water', subUnits: false }],
  ['types', { typeIds: ['tpt_call', 'tpt_email'] }],
  ['staff as attendee or author', { staffIds: ['st_4', 'st_3'] }],
  ['people', { personIds: ['pp_hr_1', 'pp_riv_1'] }],
  ['shown projects', { shownProjectIds: ['prj_1', 'prj_2'] }],
  ['from', { from: '2026-10-01' }],
  ['to', { to: '2026-06-30' }],
  ['from and to', { from: '2026-06-01', to: '2026-09-30' }],
  ['open actions', { openActions: true }],
  ['a one-word search', { q: 'review' }],
  ['a search where every word must match', { q: 'FEES year' }],
  ['a search ignoring accents', { q: 'CAFÉ' }],
  ['a search in the notes', { q: 'fallback' }],
  [
    'scope, type, dates and search together',
    { scope: 'cl_acme', typeIds: ['tpt_meeting', 'tpt_workshop'], from: '2026-05-01', q: 'e' },
  ],
  [
    'staff, people and open actions together',
    { staffIds: ['st_9'], personIds: ['pp_hr_1'], openActions: true },
  ],
  ['a search nothing matches', { q: 'zzzz' }],
];

const ACTION_CASES: [string, Partial<ActionFilters>][] = [
  ['the page defaults (mine, open)', { mine: true, status: 'open', subUnits: true }],
  ['no filters (open)', {}],
  ['every status', { status: 'all' }],
  ['overdue', { status: 'overdue' }],
  ['done', { status: 'done' }],
  ['mine, every status', { mine: true, status: 'all' }],
  ['owners', { ownerIds: ['st_9', 'st_1'], status: 'all' }],
  ['a scope with its sub-units', { scope: 'cl_acme', status: 'all' }],
  ['a unit on its own', { scope: 'cl_tech', subUnits: false, status: 'all' }],
  ['a search of the text', { q: 'case study', status: 'all' }],
  ['a search of the touchpoint subject', { q: 'strategy', status: 'all' }],
  ['a search of people’s names', { q: 'priya', status: 'all' }],
  ['a search across text and names', { q: 'review ellis', status: 'all' }],
  ['a search ignoring accents', { q: 'cafe', status: 'all' }],
  ['a search with a percent sign', { q: '50%', status: 'all' }],
  ['mine, overdue and a search', { mine: true, status: 'overdue', q: 'the' }],
  ['a search nothing matches', { q: 'zzzz', status: 'all' }],
];

describe('touchpointsPage', () => {
  it.each(TOUCHPOINT_CASES)('matches filterTouchpoints for %s', async (_name, filters) => {
    const expected = served(filterTouchpoints(touchpoints, filters));
    const { items, totals } = await readAll((cursor) =>
      touchpointsPage(db, { filters, pageSize: PAGE_SIZE, cursor, today: TODAY }),
    );

    expect(items).toEqual(expected);
    expect(totals).toEqual([expected.length]);
  });

  it('starts from a cursor half-way', async () => {
    const expected = served(filterTouchpoints(touchpoints, {}));
    const first = await touchpointsPage(db, { filters: {}, pageSize: 5, today: TODAY });
    const second = await touchpointsPage(db, {
      filters: {},
      pageSize: 5,
      cursor: first.nextCursor,
      today: TODAY,
    });

    expect(first.items).toEqual(expected.slice(0, 5));
    expect(second.items).toEqual(expected.slice(5, 10));
  });

  it('treats % and _ in a search as plain text', async () => {
    const ids = async (q: string) =>
      (await touchpointsPage(db, { filters: { q }, pageSize: 50, today: TODAY })).items.map(
        (e) => e.id,
      );

    expect(await ids('50%')).toEqual(['tp_pct']);
    expect(await ids('plan_b')).toEqual(['tp_pct']);
    expect(await ids('back\\slash')).toEqual(['tp_cafe']);
  });

  it('reads the default page through the touchpoint date index', async () => {
    await expectIndexScan(db, touchpointsPageQuery({ subUnits: true }, 26), 'touchpoint');
  });
});

describe('actionsPage', () => {
  it.each(ACTION_CASES)('matches filterActions for %s', async (_name, filters) => {
    const expected = served(filterActions(actions, filters, actionContext(filters)));
    const { items, totals } = await readAll((cursor) =>
      actionsPage(db, {
        filters,
        pageSize: PAGE_SIZE,
        cursor,
        today: TODAY,
        callerStaffId: CALLER,
      }),
    );

    expect(items).toEqual(expected);
    expect(totals).toEqual([expected.length]);
  });

  it('answers mine for the caller it is given', async () => {
    const page = await actionsPage(db, {
      filters: { mine: true, status: 'all' },
      pageSize: 50,
      today: TODAY,
      callerStaffId: 'st_9',
    });

    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((a) => a.ownerId === 'st_9')).toBe(true);
  });

  it('reads the default page through the action owner and due date index', async () => {
    await expectIndexScan(
      db,
      actionsPageQuery({ mine: true, status: 'open' }, { today: TODAY, callerStaffId: CALLER }, 26),
      'action',
    );
  });
});
