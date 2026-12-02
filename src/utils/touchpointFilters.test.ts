import { describe, expect, it } from 'vitest';
import type { Touchpoint } from '@/types';
import { filterTouchpoints, matchesTouchpoint } from '@/utils/touchpointFilters';

// Scope fields as the triggers stamp them, for the tree grp > uk > flood, and riv.
const SCOPE: Record<string, string[]> = {
  uk: ['grp', 'uk'],
  flood: ['flood', 'grp', 'uk'],
  riv: ['riv'],
};

const tp = (id: string, date: string, extra: Partial<Touchpoint> = {}): Touchpoint => {
  const organisationId = extra.organisationId ?? 'uk';
  return {
    id,
    organisationId,
    date,
    subject: `Subject ${id}`,
    notes: '',
    internalAttendeeIds: [],
    externalAttendeeNames: [],
    personIds: [],
    typeId: 'meeting',
    createdAt: `${date}T09:00:00.000Z`,
    createdBy: 'st_1',
    unitIds: [organisationId],
    scopeIds: SCOPE[organisationId],
    ...extra,
  };
};

const list: Touchpoint[] = [
  tp('t1', '2026-11-01', { internalAttendeeIds: ['st_2'], personIds: ['p1'] }),
  tp('t2', '2026-11-10', {
    organisationId: 'riv',
    createdBy: 'st_2',
    typeId: 'call',
    shownProjectIds: ['prj_a'],
  }),
  tp('t3', '2026-11-20', { organisationId: 'flood', projectIds: ['prj_a'], hasOpenActions: true }),
  tp('t4', '2026-11-20', { organisationId: 'flood', createdAt: '2026-11-20T08:00:00.000Z' }),
];

const ids = (items: Touchpoint[]): string[] => items.map((e) => e.id);

describe('filterTouchpoints', () => {
  it('returns newest first, tie-broken by creation time', () =>
    expect(ids(filterTouchpoints(list, {}))).toEqual(['t3', 't4', 't2', 't1']));
  it('includes sub-units by default scope', () =>
    expect(ids(filterTouchpoints(list, { scope: 'uk', subUnits: true }))).toEqual([
      't3',
      't4',
      't1',
    ]));
  it('scopes to the unit only', () =>
    expect(ids(filterTouchpoints(list, { scope: 'uk', subUnits: false }))).toEqual(['t1']));
  it("includes a touchpoint logged elsewhere that involves the unit's people (behaviour change 1)", () => {
    const elsewhere = tp('t5', '2026-11-25', {
      organisationId: 'riv',
      personIds: ['p_uk'],
      unitIds: ['riv', 'uk'],
      scopeIds: ['grp', 'riv', 'uk'],
    });
    expect(ids(filterTouchpoints([...list, elsewhere], { scope: 'uk', subUnits: false }))).toEqual([
      't5',
      't1',
    ]);
  });
  it('matches staff by attendance or author', () =>
    expect(ids(filterTouchpoints(list, { staffIds: ['st_2'] }))).toEqual(['t2', 't1']));
  it('treats the date range inclusively', () =>
    expect(ids(filterTouchpoints(list, { from: '2026-11-01', to: '2026-11-01' }))).toEqual(['t1']));
  it('filters by type and person', () => {
    expect(ids(filterTouchpoints(list, { typeIds: ['call'] }))).toEqual(['t2']);
    expect(ids(filterTouchpoints(list, { personIds: ['p1'] }))).toEqual(['t1']);
  });
  it('filters open next steps', () =>
    expect(ids(filterTouchpoints(list, { openActions: true }))).toEqual(['t3']));
  it('finds where a project was shown, not just discussed', () =>
    expect(ids(filterTouchpoints(list, { shownProjectIds: ['prj_a'] }))).toEqual(['t2']));
  it('searches subject text', () =>
    expect(ids(filterTouchpoints(list, { q: 'subject t2' }))).toEqual(['t2']));
});

describe('matchesTouchpoint', () => {
  it('scopes through scopeIds, or unitIds when sub-units are off', () => {
    const e = tp('x', '2026-11-10');
    expect(matchesTouchpoint(e, { scope: 'grp' })).toBe(true);
    expect(matchesTouchpoint(e, { scope: 'grp', subUnits: false })).toBe(false);
    expect(matchesTouchpoint({ ...e, scopeIds: undefined }, { scope: 'uk' })).toBe(false);
  });
  it('reads open actions from hasOpenActions', () => {
    expect(
      matchesTouchpoint(tp('x', '2026-11-10', { hasOpenActions: true }), { openActions: true }),
    ).toBe(true);
    expect(matchesTouchpoint(tp('x', '2026-11-10'), { openActions: true })).toBe(false);
  });
  it('requires every search word in the subject or notes', () => {
    const e = tp('e', '2026-11-10', { notes: 'bid outline' });
    expect(matchesTouchpoint(e, { q: 'BID  outline' })).toBe(true);
    expect(matchesTouchpoint(e, { q: 'bid missing' })).toBe(false);
  });
});
