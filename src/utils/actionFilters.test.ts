import { describe, expect, it } from 'vitest';
import type { ActionItem, Client } from '@/types';
import { filterActions, groupActionsByDue } from '@/utils/actionFilters';
import { buildOrgIndex } from '@/utils/orgTree';

const now = new Date(2026, 10, 27, 10);

const unit = (id: string, parentId?: string): Client =>
  ({ id, name: id, ...(parentId ? { parentId } : {}) }) as Client;

const action = (id: string, dueDate: string, extra: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: `Action ${id}`,
  dueDate,
  ownerId: 'st_1',
  stakeholderIds: [],
  createdAt: '',
  createdBy: '',
  ...extra,
});

const list = [
  action('late', '2026-11-20', { clientId: 'flood' }),
  action('soon', '2026-11-30', { ownerId: 'st_2', clientId: 'riv' }),
  action('today', '2026-11-27', { stakeholderIds: ['p1'] }),
  action('later', '2027-01-15', { text: 'Send the bid outline', clientId: 'uk' }),
  action('done', '2026-11-10', { completedAt: '2026-11-09T10:00:00.000Z', clientId: 'uk' }),
];

const ctx = {
  index: buildOrgIndex([unit('grp'), unit('uk', 'grp'), unit('flood', 'uk'), unit('riv')]),
  staffId: 'st_1',
  now,
  personUnit: new Map([['p1', 'flood']]),
};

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
