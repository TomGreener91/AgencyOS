import { describe, expect, it } from 'vitest';
import type { ActionItem } from '@/types';
import {
  filterActions,
  groupActionsByDue,
  matchesAction,
  searchWords,
} from '@/utils/actionFilters';

const now = new Date(2026, 10, 27, 10);

// Scope fields as the triggers stamp them, for the tree grp > uk > flood, and riv.
const SCOPE: Record<string, string[]> = {
  uk: ['grp', 'uk'],
  flood: ['flood', 'grp', 'uk'],
  riv: ['riv'],
};
const inUnit = (unit: string): Pick<ActionItem, 'unitIds' | 'scopeIds'> => ({
  unitIds: [unit],
  scopeIds: SCOPE[unit],
});

const action = (id: string, dueDate: string, extra: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: `Action ${id}`,
  dueDate,
  ownerId: 'st_1',
  personIds: [],
  createdAt: '',
  createdBy: '',
  ...extra,
});

const list = [
  action('late', '2026-11-20', { organisationId: 'flood', ...inUnit('flood') }),
  action('soon', '2026-11-30', { ownerId: 'st_2', organisationId: 'riv', ...inUnit('riv') }),
  // No unit of its own: its person p1 is in flood, so the triggers stamp flood's scope.
  action('today', '2026-11-27', { personIds: ['p1'], ...inUnit('flood') }),
  action('later', '2027-01-15', {
    text: 'Send the bid outline',
    organisationId: 'uk',
    ...inUnit('uk'),
  }),
  action('done', '2026-11-10', {
    completedAt: '2026-11-09T10:00:00.000Z',
    organisationId: 'uk',
    ...inUnit('uk'),
  }),
];

const ctx = { today: '2026-11-27', staffId: 'st_1' };

const ids = (items: ActionItem[]): string[] => items.map((a) => a.id);

describe('filterActions', () => {
  it('shows open actions by default, soonest due first', () =>
    expect(ids(filterActions(list, {}, ctx))).toEqual(['late', 'today', 'soon', 'later']));
  it('limits to my actions', () =>
    expect(ids(filterActions(list, { mine: true }, ctx))).toEqual(['late', 'today', 'later']));
  it('filters by owner', () =>
    expect(ids(filterActions(list, { ownerIds: ['st_2'] }, ctx))).toEqual(['soon']));
  it('shows only overdue actions (today is not overdue)', () =>
    expect(ids(filterActions(list, { status: 'overdue' }, ctx))).toEqual(['late']));
  it('shows done actions, most recently completed first', () =>
    expect(ids(filterActions(list, { status: 'done' }, ctx))).toEqual(['done']));
  it('shows everything when asked', () =>
    expect(filterActions(list, { status: 'all' }, ctx)).toHaveLength(5));
  it('scopes to an organisation subtree, including actions on people inside it', () =>
    expect(ids(filterActions(list, { scope: 'uk' }, ctx))).toEqual(['late', 'today', 'later']));
  it('can exclude sub-units', () =>
    expect(ids(filterActions(list, { scope: 'uk', subUnits: false }, ctx))).toEqual(['later']));
  it('searches the action text', () =>
    expect(ids(filterActions(list, { q: 'bid outline' }, ctx))).toEqual(['later']));
});

describe('groupActionsByDue', () => {
  it('buckets actions into overdue, this week, later and done, skipping empty groups', () =>
    expect(
      groupActionsByDue(filterActions(list, { status: 'all' }, ctx), now).map((g) => [
        g.key,
        g.items.map((a) => a.id),
      ]),
    ).toEqual([
      ['overdue', ['late']],
      ['week', ['today', 'soon']],
      ['later', ['later']],
      ['done', ['done']],
    ]));
});

const matchCtx = { today: '2026-11-27', staffId: 'st_1' };

describe('matchesAction', () => {
  it('matches each status', () => {
    const done = action('d', '2026-11-20', {
      completedAt: '2026-11-21T10:00:00.000Z',
      open: false,
    });
    const due = action('f', '2026-11-20', { dueDate: '2026-11-27' });
    expect(matchesAction(action('o', '2026-11-20'), { status: 'overdue' }, matchCtx)).toBe(true);
    expect(matchesAction(due, { status: 'overdue' }, matchCtx)).toBe(false);
    expect(matchesAction(due, {}, matchCtx)).toBe(true);
    expect(matchesAction(done, {}, matchCtx)).toBe(false);
    expect(matchesAction(done, { status: 'done' }, matchCtx)).toBe(true);
    expect(matchesAction(done, { status: 'all' }, matchCtx)).toBe(true);
  });

  it('applies mine and owners together', () => {
    expect(matchesAction(action('a', '2026-11-20'), { mine: true }, matchCtx)).toBe(true);
    expect(
      matchesAction(action('a', '2026-11-20'), { mine: true }, { today: matchCtx.today }),
    ).toBe(false);
    expect(
      matchesAction(action('a', '2026-11-20'), { mine: true, ownerIds: ['st_2'] }, matchCtx),
    ).toBe(false);
  });

  it('scopes through scopeIds, or unitIds when sub-units are off', () => {
    const a = action('a', '2026-11-20', inUnit('uk'));
    expect(matchesAction(a, { scope: 'grp' }, matchCtx)).toBe(true);
    expect(matchesAction(a, { scope: 'grp', subUnits: false }, matchCtx)).toBe(false);
  });

  it('matches search words by text, touchpoint subject or person name ids', () => {
    const a = action('a', '2026-11-20', {
      text: 'Send bid',
      touchpointSubject: 'Kick-off',
      personIds: ['p1'],
    });
    const words = searchWords('  Kick-off   ANN ');
    expect(words).toEqual(['kick-off', 'ann']);
    expect(
      matchesAction(a, { q: 'kick-off ann' }, { ...matchCtx, nameMatches: [[], ['p1']] }),
    ).toBe(true);
    expect(
      matchesAction(a, { q: 'kick-off ann' }, { ...matchCtx, nameMatches: [[], ['p2']] }),
    ).toBe(false);
    // A name match counts only for its own word.
    expect(
      matchesAction(a, { q: 'ann kick-off' }, { ...matchCtx, nameMatches: [[], ['p1']] }),
    ).toBe(false);
    expect(matchesAction(a, { q: 'send' }, matchCtx)).toBe(true);
  });
});
