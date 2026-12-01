import { describe, expect, it } from 'vitest';
import type { Engagement } from '@/types';
import type { FieldClause, QueryClause } from '@/utils/queryPlan';
import type { TouchpointFilters } from '@/utils/touchpointFilters';
import {
  chooseDriver,
  matchesTouchpoint,
  planTouchpointQuery,
  type DriverKind,
} from '@/utils/touchpointQuery';

const tp = (id: string, extra: Partial<Engagement> = {}): Engagement => ({
  id,
  clientId: 'uk',
  date: '2026-11-10',
  subject: `Subject ${id}`,
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds: [],
  typeId: 'meeting',
  createdBy: 'st_1',
  unitIds: ['uk'],
  scopeIds: ['grp', 'uk'],
  ...extra,
});

// Evaluates a plan's where clauses in memory, as Firestore would, to check the plan partitions
// the filters between the query and the residual without losing or adding matches.
const field = (e: Engagement, name: string): unknown => (e as Record<string, unknown>)[name];
const holds = (e: Engagement, c: FieldClause): boolean => {
  const v = field(e, c.field);
  switch (c.op) {
    case '==':
      return v === c.value;
    case '<':
      return typeof v === 'string' && v < (c.value as string);
    case '<=':
      return typeof v === 'string' && v <= (c.value as string);
    case '>=':
      return typeof v === 'string' && v >= (c.value as string);
    case 'array-contains':
      return Array.isArray(v) && v.includes(c.value);
    case 'array-contains-any':
      return Array.isArray(v) && (c.value as unknown[]).some((x) => v.includes(x));
  }
};
const passesWhere = (e: Engagement, where: QueryClause[]): boolean =>
  where.every((c) => ('or' in c ? c.or.some((d) => holds(e, d)) : holds(e, c)));

const sample: Engagement[] = [
  tp('a', { internalAttendeeIds: ['st_9'] }),
  tp('b', { createdBy: 'st_9', date: '2026-10-01' }),
  tp('c', { createdBy: 'st_9', unitIds: ['riv'], scopeIds: ['riv'] }),
  tp('d', { stakeholderIds: ['p1'], typeId: 'call', hasOpenActions: true }),
  tp('e', { stakeholderIds: ['p2'], internalAttendeeIds: ['st_9'], notes: 'bid outline' }),
  tp('f', { unitIds: ['flood'], scopeIds: ['flood', 'grp', 'uk'], shownProjectIds: ['prj'] }),
];

const filterCases: Partial<TouchpointFilters>[] = [
  {},
  { scope: 'uk' },
  { scope: 'uk', subUnits: false },
  { scope: 'uk', staffIds: ['st_9'], from: '2026-11-01', to: '2026-11-30' },
  { stakeholderIds: ['p1', 'p2'], staffIds: ['st_9'] },
  { staffIds: ['st_9'], typeIds: ['meeting'] },
  { typeIds: ['meeting', 'call'], openActions: true },
  { q: 'bid', shownProjectIds: ['prj'] },
];

describe('matchesTouchpoint', () => {
  it('scopes through scopeIds, or unitIds when sub-units are off', () => {
    expect(matchesTouchpoint(tp('x'), { scope: 'grp' })).toBe(true);
    expect(matchesTouchpoint(tp('x'), { scope: 'grp', subUnits: false })).toBe(false);
    expect(matchesTouchpoint(tp('x', { scopeIds: undefined }), { scope: 'uk' })).toBe(false);
  });
  it('reads open actions from hasOpenActions', () => {
    expect(matchesTouchpoint(tp('x', { hasOpenActions: true }), { openActions: true })).toBe(true);
    expect(matchesTouchpoint(tp('x'), { openActions: true })).toBe(false);
  });
  it('requires every search word in the subject or notes', () => {
    expect(matchesTouchpoint(sample[4], { q: 'BID  outline' })).toBe(true);
    expect(matchesTouchpoint(sample[4], { q: 'bid missing' })).toBe(false);
  });
});

describe('planTouchpointQuery', () => {
  const f: Partial<TouchpointFilters> = {
    scope: 'uk',
    staffIds: ['st_9'],
    from: '2026-11-01',
    to: '2026-11-30',
  };

  it('drives scope + staff + dates by scope, leaving staff to the residual', () => {
    const plan = planTouchpointQuery(f);
    expect(plan.driver).toBe('scope');
    expect(plan.where).toEqual([
      { field: 'scopeIds', op: 'array-contains', value: 'uk' },
      { field: 'date', op: '>=', value: '2026-11-01' },
      { field: 'date', op: '<=', value: '2026-11-30' },
    ]);
    expect(plan.orderBy).toEqual([{ field: 'date', dir: 'desc' }]);
    expect(plan.exact).toBe(false);
    expect(plan.candidates).toEqual(['scope', 'staff']);
    expect(plan.residual(tp('x', { createdBy: 'st_9' }))).toBe(true);
    expect(plan.residual(tp('x'))).toBe(false);
  });

  it('drives by staff when asked, as attendee or author, leaving scope to the residual', () => {
    const plan = planTouchpointQuery(f, 'staff');
    expect(plan.driver).toBe('staff');
    expect(plan.where[0]).toEqual({
      or: [
        { field: 'internalAttendeeIds', op: 'array-contains', value: 'st_9' },
        { field: 'createdBy', op: '==', value: 'st_9' },
      ],
    });
    expect(plan.residual(tp('x', { unitIds: ['riv'], scopeIds: ['riv'] }))).toBe(false);
    expect(plan.residual(tp('x'))).toBe(true);
  });

  it('ignores a requested driver whose filter is not set', () => {
    expect(planTouchpointQuery({ scope: 'uk' }, 'people').driver).toBe('scope');
  });

  it('is exact for dates only, with no driver', () => {
    const plan = planTouchpointQuery({ from: '2026-11-01' });
    expect(plan.exact).toBe(true);
    expect(plan.candidates).toEqual([]);
    expect(plan.driver).toBeUndefined();
  });

  it('queries a single type and leaves several to the residual', () => {
    expect(planTouchpointQuery({ typeIds: ['call'] })).toMatchObject({
      where: [{ field: 'typeId', op: '==', value: 'call' }],
      exact: true,
    });
    const several = planTouchpointQuery({ typeIds: ['call', 'meeting'] });
    expect(several.where).toEqual([]);
    expect(several.exact).toBe(false);
  });

  it('uses unitIds when sub-units are off and array-contains-any for several people', () => {
    expect(planTouchpointQuery({ scope: 'uk', subUnits: false }).where[0]).toEqual({
      field: 'unitIds',
      op: 'array-contains',
      value: 'uk',
    });
    expect(planTouchpointQuery({ stakeholderIds: ['p1', 'p2'] }).where[0]).toEqual({
      field: 'stakeholderIds',
      op: 'array-contains-any',
      value: ['p1', 'p2'],
    });
  });

  it('drops drivers past Firestore disjunction limits to the residual', () => {
    const staffIds = Array.from({ length: 16 }, (_, i) => `st_${i}`);
    const stakeholderIds = Array.from({ length: 31 }, (_, i) => `p_${i}`);
    const plan = planTouchpointQuery({ staffIds, stakeholderIds });
    expect(plan.candidates).toEqual([]);
    expect(plan.where).toEqual([]);
    expect(plan.exact).toBe(false);
    expect(planTouchpointQuery({ staffIds: staffIds.slice(0, 15) }).candidates).toEqual(['staff']);
  });

  it('keeps the search, shown projects and open actions in the residual', () => {
    const plan = planTouchpointQuery({ q: 'bid', shownProjectIds: ['prj'], openActions: true });
    expect(plan.where).toEqual([]);
    expect(plan.exact).toBe(false);
  });

  it.each(filterCases)('matches the shared predicate for every driver: %o', (filters) => {
    const expected = sample.filter((e) => matchesTouchpoint(e, filters)).map((e) => e.id);
    const drivers: (DriverKind | undefined)[] = [
      undefined,
      ...planTouchpointQuery(filters).candidates,
    ];
    for (const driver of drivers) {
      const plan = planTouchpointQuery(filters, driver);
      const got = sample.filter((e) => passesWhere(e, plan.where) && plan.residual(e));
      expect(got.map((e) => e.id)).toEqual(expected);
    }
  });
});

describe('chooseDriver', () => {
  it('picks the smallest count', () => {
    expect(chooseDriver({ scope: 5000, staff: 400 })).toBe('staff');
    expect(chooseDriver({ scope: 0, staff: 10 })).toBe('scope');
  });
  it('breaks ties in the order scope, people, staff', () => {
    expect(chooseDriver({ scope: 7, staff: 7 })).toBe('scope');
    expect(chooseDriver({ staff: 3, people: 3 })).toBe('people');
  });
  it('returns undefined with no counts', () => expect(chooseDriver({})).toBeUndefined());
});
