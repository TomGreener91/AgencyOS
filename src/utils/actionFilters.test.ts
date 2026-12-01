import { describe, expect, it } from 'vitest';
import type { ActionItem } from '@/types';
import { filterActions, groupActionsByDue } from '@/utils/actionFilters';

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
