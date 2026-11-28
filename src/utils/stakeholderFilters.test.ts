import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { Client, Stakeholder } from '@/types';
import { buildOrgIndex } from '@/utils/orgTree';
import { filterStakeholders } from '@/utils/stakeholderFilters';

const unit = (id: string, name: string, extra: Partial<Client> = {}): Client => ({
  id,
  name,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  ...extra,
});

const person = (id: string, clientId: string, extra: Partial<Stakeholder> = {}): Stakeholder => ({
  id,
  fullName: id,
  clientId,
  isMainContact: false,
  sectorIds: [],
  supportingOwnerIds: [],
  tagIds: [],
  connections: [],
  playbook: {},
  links: [],
  roleHistory: [],
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  ...extra,
});

const index = buildOrgIndex([
  unit('grp', 'Acme Group', { relationship: 'internal' }),
  unit('uk', 'Acme UK', { parentId: 'grp' }),
  unit('water', 'Water', { parentId: 'uk' }),
  unit('flood', 'Flood Resilience', { parentId: 'water' }),
  unit('riv', 'Riverside Authority', { relationship: 'external' }),
]);

const list: Stakeholder[] = [
  person('p1', 'uk', {
    fullName: 'Morgan Ellis',
    isMainContact: true,
    relationshipLevel: 3,
    importanceLevel: 5,
    ownerId: 'st_1',
    cadence: 'monthly',
    lastTouchpointAt: '2026-11-20',
    tagIds: ['tag_key'],
  }),
  person('p2', 'flood', {
    fullName: 'Chris Patel',
    relationshipLevel: 4,
    importanceLevel: 2,
    ownerId: 'st_2',
    nextStepDueAt: '2026-11-01',
  }),
  person('p3', 'grp', { fullName: 'Zoë Ward', jobTitle: 'Finance Partner' }),
  person('p4', 'riv', { fullName: 'Taylor Nguyen', fields: { market: ['mkt_uk'] } }),
  person('p5', 'uk', { fullName: 'Lee Marsh', archived: true }),
];

const ctx = {
  index,
  settings: DEFAULT_CRM_SETTINGS,
  now: new Date(2026, 10, 27, 10),
};
const ids = (people: Stakeholder[]): string[] => people.map((p) => p.id);

describe('filterStakeholders', () => {
  it('scopes to a unit including sub-units', () =>
    expect(ids(filterStakeholders(list, { scope: 'uk', subUnits: true }, ctx))).toEqual([
      'p1',
      'p2',
    ]));
  it('scopes to the unit only', () =>
    expect(ids(filterStakeholders(list, { scope: 'uk', subUnits: false }, ctx))).toEqual(['p1']));
  it('derives internal/external from the tree', () =>
    expect(ids(filterStakeholders(list, { relationship: 'external' }, ctx))).toEqual(['p4']));
  it('ORs within a field and ANDs across fields', () =>
    expect(
      ids(filterStakeholders(list, { relationshipLevels: ['3', '4'], mainOnly: true }, ctx)),
    ).toEqual(['p1']));
  it('filters by importance, including people not yet rated', () => {
    expect(ids(filterStakeholders(list, { importanceLevels: ['5'] }, ctx))).toEqual(['p1']);
    expect(ids(filterStakeholders(list, { relationshipLevels: ['unset'] }, ctx))).toEqual([
      'p3',
      'p4',
    ]);
  });
  it('filters by owner, custom fields and tags', () => {
    expect(ids(filterStakeholders(list, { ownerIds: ['st_2'] }, ctx))).toEqual(['p2']);
    expect(ids(filterStakeholders(list, { fields: 'market:mkt_uk' }, ctx))).toEqual(['p4']);
    expect(ids(filterStakeholders(list, { tagIds: ['tag_key'] }, ctx))).toEqual(['p1']);
  });
  it('searches the unit path and ignores accents', () => {
    expect(ids(filterStakeholders(list, { q: 'flood resilience' }, ctx))).toEqual(['p2']);
    expect(ids(filterStakeholders(list, { q: 'zoe' }, ctx))).toEqual(['p3']);
    expect(ids(filterStakeholders(list, { q: 'finance partner' }, ctx))).toEqual(['p3']);
  });
  it('flags overdue next steps and inactive relationships', () => {
    expect(ids(filterStakeholders(list, { overdue: true }, ctx))).toEqual(['p2']);
    expect(ids(filterStakeholders(list, { inactive: true }, ctx))).toEqual(['p2', 'p3', 'p4']);
  });
  it('hides archived unless asked', () => {
    expect(ids(filterStakeholders(list, {}, ctx))).not.toContain('p5');
    expect(ids(filterStakeholders(list, { archived: true }, ctx))).toContain('p5');
  });
});
