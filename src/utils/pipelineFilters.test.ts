import { describe, expect, it } from 'vitest';
import { proj } from '@/test/crmFixtures';
import type { Client, CustomFieldDefinition, Engagement, Project, Stakeholder } from '@/types';
import { filterPipeline } from '@/utils/pipelineFilters';
import { buildOrgIndex } from '@/utils/orgTree';

const unit = (id: string, parentId?: string, extra: Partial<Client> = {}): Client => ({
  id,
  name: id,
  parentId,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  ...extra,
});

const market: CustomFieldDefinition = {
  id: 'market',
  name: 'Market',
  kind: 'single',
  appliesTo: ['stakeholder', 'organisation'],
  inheritInTree: true,
  order: 1,
};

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
  index: buildOrgIndex([
    unit('grp', undefined, { fields: { market: ['m1'] } }),
    unit('uk', 'grp'),
    unit('riv'),
  ]),
  stakeholders: new Map<string, Stakeholder>(['p1', 'p2'].map((id) => [id, { id } as Stakeholder])),
  engagements,
  fieldDefs: [market],
};

const list: Project[] = [
  proj({
    id: 'o1',
    name: 'Catchment programme',
    clientId: 'uk',
    estimatedBudgetValue: 80000,
    stakeholderIds: ['p1', 'p2'],
    involvedAt: '2026-10-05',
    strategicValue: 'high',
    leadStaffId: 'st_1',
    leadTypeId: 'lt_pursuit',
  }),
  proj({
    id: 'o2',
    name: 'Mapping',
    clientId: 'grp',
    status: 'Quoting',
    estimatedBudgetValue: 30000,
    stakeholderIds: ['p1'],
  }),
  proj({ id: 'o3', name: 'Framework', clientId: 'riv', status: 'Active', stakeholderIds: [] }),
  proj({ id: 'o4', name: 'Old idea', clientId: 'riv', status: 'Closed', closureType: 'Lost' }),
];

const ids = (items: Project[]): string[] => items.map((o) => o.id);

describe('filterPipeline', () => {
  it('filters by outcome and status', () => {
    expect(ids(filterPipeline(list, { outcomes: ['open'] }, ctx))).toEqual(['o1', 'o2']);
    expect(ids(filterPipeline(list, { outcomes: ['lost'] }, ctx))).toEqual(['o4']);
    expect(ids(filterPipeline(list, { statuses: ['Quoting'] }, ctx))).toEqual(['o2']);
  });
  it('filters influenced and single-threaded', () => {
    expect(ids(filterPipeline(list, { influenced: true }, ctx))).toEqual(['o1']);
    expect(ids(filterPipeline(list, { singleThreaded: true }, ctx))).toEqual(['o2']);
  });
  it('applies the estimated value range and ignores bad numbers', () => {
    expect(ids(filterPipeline(list, { minEstimated: '50000' }, ctx))).toEqual(['o1']);
    expect(ids(filterPipeline(list, { maxEstimated: '50000' }, ctx))).toEqual(['o2']);
    expect(ids(filterPipeline(list, { minEstimated: 'abc' }, ctx))).toHaveLength(4);
  });
  it('scopes to sub-units', () =>
    expect(ids(filterPipeline(list, { scope: 'grp', subUnits: true }, ctx))).toEqual(['o1', 'o2']));
  it('filters by strategic value, lead type, lead and search', () => {
    expect(ids(filterPipeline(list, { strategicValues: ['high'] }, ctx))).toEqual(['o1']);
    expect(ids(filterPipeline(list, { leadTypeIds: ['lt_pursuit'] }, ctx))).toEqual(['o1']);
    expect(ids(filterPipeline(list, { leadIds: ['st_1'] }, ctx))).toEqual(['o1']);
    expect(ids(filterPipeline(list, { q: 'catchment' }, ctx))).toEqual(['o1']);
  });
  it('filters by an organisation field inherited down the tree', () =>
    expect(ids(filterPipeline(list, { fields: 'market:m1' }, ctx))).toEqual(['o1', 'o2']));
});
