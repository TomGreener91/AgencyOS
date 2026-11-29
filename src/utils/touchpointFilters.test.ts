import { describe, expect, it } from 'vitest';
import type { Client, Engagement } from '@/types';
import { buildOrgIndex } from '@/utils/orgTree';
import { filterTouchpoints } from '@/utils/touchpointFilters';

const unit = (id: string, parentId?: string): Client => ({
  id,
  name: id,
  parentId,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
});

const tp = (id: string, date: string, extra: Partial<Engagement> = {}): Engagement => ({
  id,
  clientId: 'uk',
  date,
  subject: `Subject ${id}`,
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds: [],
  typeId: 'meeting',
  createdAt: `${date}T09:00:00.000Z`,
  createdBy: 'st_1',
  ...extra,
});

const ctx = {
  index: buildOrgIndex([unit('grp'), unit('uk', 'grp'), unit('flood', 'uk'), unit('riv')]),
  actions: [
    {
      id: 'a1',
      text: 'Send',
      dueDate: '2026-11-30',
      ownerId: 'st_1',
      touchpointId: 't3',
      stakeholderIds: [],
      createdAt: '',
      createdBy: '',
    },
    {
      id: 'a2',
      text: 'Done',
      dueDate: '2026-11-25',
      ownerId: 'st_1',
      touchpointId: 't4',
      completedAt: '2026-11-24',
      stakeholderIds: [],
      createdAt: '',
      createdBy: '',
    },
  ],
};

const list: Engagement[] = [
  tp('t1', '2026-11-01', { internalAttendeeIds: ['st_2'], stakeholderIds: ['p1'] }),
  tp('t2', '2026-11-10', {
    clientId: 'riv',
    createdBy: 'st_2',
    typeId: 'call',
    shownProjectIds: ['prj_a'],
  }),
  tp('t3', '2026-11-20', { clientId: 'flood', projectIds: ['prj_a'] }),
  tp('t4', '2026-11-20', { clientId: 'flood', createdAt: '2026-11-20T08:00:00.000Z' }),
];

const ids = (items: Engagement[]): string[] => items.map((e) => e.id);

describe('filterTouchpoints', () => {
  it('returns newest first, tie-broken by creation time', () =>
    expect(ids(filterTouchpoints(list, {}, ctx))).toEqual(['t3', 't4', 't2', 't1']));
  it('includes sub-units by default scope', () =>
    expect(ids(filterTouchpoints(list, { scope: 'uk', subUnits: true }, ctx))).toEqual([
      't3',
      't4',
      't1',
    ]));
  it('scopes to the unit only', () =>
    expect(ids(filterTouchpoints(list, { scope: 'uk', subUnits: false }, ctx))).toEqual(['t1']));
  it('matches staff by attendance or author', () =>
    expect(ids(filterTouchpoints(list, { staffIds: ['st_2'] }, ctx))).toEqual(['t2', 't1']));
  it('treats the date range inclusively', () =>
    expect(ids(filterTouchpoints(list, { from: '2026-11-01', to: '2026-11-01' }, ctx))).toEqual([
      't1',
    ]));
  it('filters by type and person', () => {
    expect(ids(filterTouchpoints(list, { typeIds: ['call'] }, ctx))).toEqual(['t2']);
    expect(ids(filterTouchpoints(list, { stakeholderIds: ['p1'] }, ctx))).toEqual(['t1']);
  });
  it('filters open next steps', () =>
    expect(ids(filterTouchpoints(list, { openActions: true }, ctx))).toEqual(['t3']));
  it('finds where a project was shown, not just discussed', () =>
    expect(ids(filterTouchpoints(list, { shownProjectIds: ['prj_a'] }, ctx))).toEqual(['t2']));
  it('searches subject text', () =>
    expect(ids(filterTouchpoints(list, { q: 'subject t2' }, ctx))).toEqual(['t2']));
});
