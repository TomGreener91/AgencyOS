import { describe, expect, it } from 'vitest';
import { opp } from '@/test/crmFixtures';
import type { Client, ConfigItem, Engagement, Opportunity, Stakeholder } from '@/types';
import { filterOpportunities } from '@/utils/opportunityFilters';
import { buildOrgIndex } from '@/utils/orgTree';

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

const engagements: Engagement[] = [
  {
    id: 't1',
    clientId: 'uk',
    date: '2026-10-01',
    subject: '',
    notes: '',
    internalAttendeeIds: [],
    externalAttendeeNames: [],
    stakeholderIds: ['p1'],
  },
];

const ctx = {
  index: buildOrgIndex([unit('grp'), unit('uk', 'grp'), unit('riv')]),
  stages: new Map<string, ConfigItem>([
    ['open', { id: 'open', name: 'Active', order: 1, category: 'open' }],
    ['won', { id: 'won', name: 'Won', order: 2, category: 'won' }],
  ]),
  stakeholders: new Map<string, Stakeholder>(['p1', 'p2'].map((id) => [id, { id } as Stakeholder])),
  engagements,
};

const list: Opportunity[] = [
  opp({
    id: 'o1',
    name: 'Catchment programme',
    clientId: 'uk',
    estimatedValue: 80000,
    stakeholderIds: ['p1', 'p2'],
    involvedAt: '2026-10-05',
    strategicValue: 'high',
    leadStaffId: 'st_1',
  }),
  opp({
    id: 'o2',
    name: 'Mapping',
    clientId: 'grp',
    estimatedValue: 30000,
    stakeholderIds: ['p1'],
  }),
  opp({ id: 'o3', name: 'Framework', clientId: 'riv', stageId: 'won', stakeholderIds: [] }),
  opp({ id: 'o4', name: 'Old idea', clientId: 'riv', archived: true }),
];

const ids = (items: Opportunity[]): string[] => items.map((o) => o.id);

describe('filterOpportunities', () => {
  it('hides archived unless asked', () => {
    expect(ids(filterOpportunities(list, {}, ctx))).toEqual(['o1', 'o2', 'o3']);
    expect(ids(filterOpportunities(list, { archived: true }, ctx))).toContain('o4');
  });
  it('filters by category through stages', () =>
    expect(ids(filterOpportunities(list, { categories: ['won'] }, ctx))).toEqual(['o3']));
  it('filters influenced and single-threaded', () => {
    expect(ids(filterOpportunities(list, { influenced: true }, ctx))).toEqual(['o1']);
    expect(ids(filterOpportunities(list, { singleThreaded: true }, ctx))).toEqual(['o2']);
  });
  it('applies the estimated value range and ignores bad numbers', () => {
    expect(ids(filterOpportunities(list, { minEstimated: '50000' }, ctx))).toEqual(['o1']);
    expect(ids(filterOpportunities(list, { maxEstimated: '50000' }, ctx))).toEqual(['o2']);
    expect(ids(filterOpportunities(list, { minEstimated: 'abc' }, ctx))).toEqual([
      'o1',
      'o2',
      'o3',
    ]);
  });
  it('scopes to sub-units', () =>
    expect(ids(filterOpportunities(list, { scope: 'grp', subUnits: true }, ctx))).toEqual([
      'o1',
      'o2',
    ]));
  it('filters by strategic value, lead and search', () => {
    expect(ids(filterOpportunities(list, { strategicValues: ['high'] }, ctx))).toEqual(['o1']);
    expect(ids(filterOpportunities(list, { leadIds: ['st_1'] }, ctx))).toEqual(['o1']);
    expect(ids(filterOpportunities(list, { q: 'catchment' }, ctx))).toEqual(['o1']);
  });
});
