import { HttpsError } from 'firebase-functions/v2/https';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionItem, Engagement } from '@/types';
import type { ListPage } from '@/utils/queryPlan';
import { db } from '../src/admin';
import { handleQueryActions, handleQueryTouchpoints } from '../src/lists';
import { clearFirestore } from './setup';

const { info } = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock('firebase-functions', async (original) => ({
  ...(await original<typeof import('firebase-functions')>()),
  logger: { info, warn: vi.fn(), error: vi.fn() },
}));

const ALLOWED = 'ann@example.test';
const DENIED = 'bob@example.test';
const TODAY = '2026-11-27';

const seed = async (docs: Record<string, object>): Promise<void> => {
  const entries = Object.entries(docs);
  for (let i = 0; i < entries.length; i += 400) {
    const batch = db.batch();
    for (const [path, data] of entries.slice(i, i + 400)) batch.set(db.doc(path), data);
    await batch.commit();
  }
};

const day = (n: number): string =>
  `2026-${String(Math.floor(n / 28) + 1).padStart(2, '0')}-${String((n % 28) + 1).padStart(2, '0')}`;

const touchpoint = (
  id: string,
  n: number,
  over: Partial<Engagement> = {},
): Omit<Engagement, 'id'> => ({
  clientId: 'uk',
  date: day(n),
  subject: `Subject ${id}`,
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds: [],
  typeId: 'meeting',
  createdBy: 'st_1',
  unitIds: ['uk'],
  scopeIds: ['grp', 'uk'],
  ...over,
});

const action = (id: string, over: Partial<ActionItem> = {}): Omit<ActionItem, 'id'> => ({
  text: `Action ${id}`,
  dueDate: '2026-11-20',
  ownerId: 'st_ann',
  stakeholderIds: [],
  createdAt: '2026-11-01T09:00:00.000Z',
  createdBy: 'st_ann',
  open: true,
  unitIds: ['uk'],
  scopeIds: ['grp', 'uk'],
  ...over,
});

const input = (filters: object, extra: object = {}) => ({
  filters,
  pageSize: 10,
  today: TODAY,
  ...extra,
});

const ids = <T extends { id: string }>(page: ListPage<T>): string[] => page.items.map((i) => i.id);

const lastLog = (): Record<string, unknown> =>
  info.mock.calls.at(-1)?.[1] as Record<string, unknown>;

beforeEach(async () => {
  await clearFirestore();
  info.mockClear();
  await seed({
    'staff/st_ann': { name: 'Ann', email: ALLOWED, permissionIds: ['perm_crm'] },
    'staff/st_bob': { name: 'Bob', email: DENIED, permissionIds: ['perm_projects'] },
    'configurations/master/permissions/perm_crm': {
      name: 'CRM',
      access: { engagements: { enabled: true, actions: {} } },
    },
    'configurations/master/permissions/perm_projects': {
      name: 'Projects',
      access: { projects: { enabled: true, actions: {} } },
    },
  });
});

describe('handleQueryTouchpoints', () => {
  it('returns scoped results newest first, with an exact total', async () => {
    await seed({
      'engagements/t1': touchpoint('t1', 1),
      'engagements/t2': touchpoint('t2', 5),
      'engagements/t3': touchpoint('t3', 3, { unitIds: ['riv'], scopeIds: ['riv'] }),
      'engagements/t4': touchpoint('t4', 9, {
        unitIds: ['flood'],
        scopeIds: ['flood', 'grp', 'uk'],
      }),
    });
    const page = await handleQueryTouchpoints(ALLOWED, input({ scope: 'uk' }));
    expect(ids(page)).toEqual(['t4', 't2', 't1']);
    expect(page.total).toBe(3);
    expect(page.nextCursor).toBeUndefined();
    expect(page.truncated).toBe(false);
  });

  it('pages across two batches with no duplicates or gaps', async () => {
    const docs: Record<string, object> = {};
    const matching: string[] = [];
    for (let n = 0; n < 150; n += 1) {
      const id = `t${String(n).padStart(3, '0')}`;
      const hit = n % 3 !== 0;
      if (hit) matching.push(id);
      docs[`engagements/${id}`] = touchpoint(id, n % 10, { notes: hit ? 'bid' : 'other' });
    }
    await seed(docs);
    const seen: string[] = [];
    let cursor;
    for (let call = 0; call < 5; call += 1) {
      const page: ListPage<Engagement> = await handleQueryTouchpoints(
        ALLOWED,
        input({ q: 'bid' }, { pageSize: 80, cursor }),
      );
      seen.push(...ids(page));
      expect(page.total).toBeUndefined();
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect([...seen].sort()).toEqual([...matching].sort());
    expect(lastLog().reads).toBeGreaterThan(0);
  });

  it('reads the smaller side: scope + staff drives by the staff member', async () => {
    const docs: Record<string, object> = {};
    for (let n = 0; n < 20; n += 1) docs[`engagements/s${n}`] = touchpoint(`s${n}`, n);
    docs['engagements/s3'] = touchpoint('s3', 3, { internalAttendeeIds: ['st_9'] });
    docs['engagements/s7'] = touchpoint('s7', 7, { createdBy: 'st_9' });
    docs['engagements/s9'] = touchpoint('s9', 9, { internalAttendeeIds: ['st_9'] });
    docs['engagements/x1'] = touchpoint('x1', 4, {
      createdBy: 'st_9',
      unitIds: ['riv'],
      scopeIds: ['riv'],
    });
    docs['engagements/x2'] = touchpoint('x2', 8, {
      internalAttendeeIds: ['st_9'],
      unitIds: ['riv'],
      scopeIds: ['riv'],
    });
    await seed(docs);

    const filters = { scope: 'uk', staffIds: ['st_9'] };
    const page = await handleQueryTouchpoints(ALLOWED, input(filters));
    expect(lastLog().driver).toBe('staff');
    expect(ids(page)).toEqual(['s9', 's7', 's3']);
    expect(page.total).toBeUndefined();
  });

  it('applies residual filters, with a total only when the plan is exact', async () => {
    await seed({
      'engagements/a': touchpoint('a', 10, { notes: 'bid outline' }),
      'engagements/b': touchpoint('b', 11),
      'engagements/c': touchpoint('c', 40),
    });
    const searched = await handleQueryTouchpoints(ALLOWED, input({ q: 'bid' }));
    expect(ids(searched)).toEqual(['a']);
    expect(searched.total).toBeUndefined();

    const dated = await handleQueryTouchpoints(ALLOWED, input({ from: day(10), to: day(12) }));
    expect(ids(dated)).toEqual(['b', 'a']);
    expect(dated.total).toBe(2);
  });

  it('pages an exact plan by one look-ahead row', async () => {
    const docs: Record<string, object> = {};
    for (let n = 0; n < 4; n += 1) docs[`engagements/e${n}`] = touchpoint(`e${n}`, n);
    await seed(docs);
    const first = await handleQueryTouchpoints(ALLOWED, input({}, { pageSize: 2 }));
    expect(ids(first)).toEqual(['e3', 'e2']);
    const second = await handleQueryTouchpoints(
      ALLOWED,
      input({}, { pageSize: 2, cursor: first.nextCursor }),
    );
    expect(ids(second)).toEqual(['e1', 'e0']);
    expect(second.nextCursor).toBeUndefined();
    expect(second.total).toBe(4);
  });

  it('reports truncated when the scan cap is hit', async () => {
    const docs: Record<string, object> = {};
    for (let n = 0; n < 6; n += 1) docs[`engagements/m${n}`] = touchpoint(`m${n}`, n);
    await seed(docs);
    const page = await handleQueryTouchpoints(ALLOWED, input({ q: 'nomatch' }), { scanCap: 3 });
    expect(page.items).toEqual([]);
    expect(page.truncated).toBe(true);
    expect(page.nextCursor).toBeDefined();
    expect(lastLog().truncated).toBe(true);
  });

  it('denies a staff member without access to the page', async () => {
    await expect(handleQueryTouchpoints(DENIED, input({}))).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await expect(handleQueryTouchpoints('nobody@example.test', input({}))).rejects.toBeInstanceOf(
      HttpsError,
    );
  });

  it('rejects an unauthenticated caller', async () => {
    await expect(handleQueryTouchpoints(undefined, input({}))).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });
});

describe('handleQueryActions', () => {
  beforeEach(() =>
    seed({
      'actions/a1': action('a1', { text: 'Send the bid', dueDate: '2026-11-10' }),
      'actions/a2': action('a2', { stakeholderIds: ['p_ann'], dueDate: '2026-11-25' }),
      'actions/a3': action('a3', { ownerId: 'st_bob', dueDate: '2026-11-15' }),
      'actions/a4': action('a4', { dueDate: '2026-12-05' }),
      'actions/a5': action('a5', {
        open: false,
        completedAt: '2026-11-21T10:00:00.000Z',
        dueDate: '2026-11-01',
      }),
    }),
  );

  it("lists the caller's open actions by due date, exactly", async () => {
    const page = await handleQueryActions(ALLOWED, input({ mine: true, status: 'open' }));
    expect(ids(page)).toEqual(['a1', 'a2', 'a4']);
    expect(page.total).toBe(3);
  });

  it('lists overdue and done actions', async () => {
    expect(ids(await handleQueryActions(ALLOWED, input({ status: 'overdue' })))).toEqual([
      'a1',
      'a3',
      'a2',
    ]);
    expect(ids(await handleQueryActions(ALLOWED, input({ status: 'done', scope: 'uk' })))).toEqual([
      'a5',
    ]);
  });

  it('lists open actions when the request has no search and no nameMatches', async () => {
    const page = await handleQueryActions(ALLOWED, input({ mine: true, status: 'open' }));
    expect(ids(page)).toEqual(['a1', 'a2', 'a4']);
  });

  it('rejects a malformed or null nameMatches', async () => {
    for (const nameMatches of [null, 'p_ann', ['p_ann'], [[1]]]) {
      await expect(
        handleQueryActions(ALLOWED, input({ status: 'open' }, { nameMatches })),
      ).rejects.toMatchObject({ code: 'invalid-argument' });
    }
  });

  it('searches by person name ids', async () => {
    const page = await handleQueryActions(
      ALLOWED,
      input({ q: 'ann', status: 'all' }, { nameMatches: [['p_ann']] }),
    );
    expect(ids(page)).toEqual(['a2']);
    expect(page.total).toBeUndefined();
  });

  it('denies a staff member without access and an unauthenticated caller', async () => {
    await expect(handleQueryActions(DENIED, input({}))).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await expect(handleQueryActions(undefined, input({}))).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });
});
