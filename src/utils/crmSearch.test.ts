import { describe, expect, it } from 'vitest';
import type { Client, Opportunity, Stakeholder } from '@/types';
import { normaliseSearchText, searchCrm } from '@/utils/crmSearch';
import { buildOrgIndex } from '@/utils/orgTree';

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

const index = buildOrgIndex([
  unit('grp', 'Acme Group', { relationship: 'internal' }),
  unit('uk', 'Acme UK', { parentId: 'grp' }),
  unit('water', 'Water', { parentId: 'uk' }),
  unit('flood', 'Flood Resilience', { parentId: 'water' }),
  unit('fin1', 'Finance', { parentId: 'uk' }),
  unit('riv', 'Riverside Authority'),
  unit('fin2', 'Finance', { parentId: 'riv' }),
  unit('ways', 'Waterways Board'),
  unit('clear', 'Clearwater Ltd'),
  unit('old', 'Old Water Co', { archived: true }),
]);

const person = (id: string, fullName: string, clientId: string, extra: Partial<Stakeholder> = {}) =>
  ({
    id,
    fullName,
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
  }) satisfies Stakeholder;

const stakeholders: Stakeholder[] = [
  person('p1', 'Zoë Ångström', 'flood', { jobTitle: 'Head of Resilience' }),
  person('p2', 'Archie Ash', 'riv', { archived: true }),
];

const opportunities: Opportunity[] = [
  {
    id: 'o1',
    name: 'Catchment programme',
    clientId: 'flood',
    stageId: 's',
    strategicValue: 'high',
    stakeholderIds: [],
    projectIds: [],
    tagIds: [],
    createdAt: '',
    createdBy: '',
    updatedAt: '',
  },
];

const src = { stakeholders, index, opportunities };

describe('normaliseSearchText', () => {
  it('strips diacritics, case and extra whitespace', () =>
    expect(normaliseSearchText('  Zoë   Ångström ')).toBe('zoe angstrom'));
});

describe('searchCrm', () => {
  it('ranks exact over prefix over substring over path-only', () =>
    expect(searchCrm('water', src).map((r) => r.label)).toEqual([
      'Water',
      'Waterways Board',
      'Clearwater Ltd',
      'Catchment programme',
      'Flood Resilience',
      'Zoë Ångström',
    ]));
  it('matches organisations by path across words', () => {
    const flood = searchCrm('acme uk flood', src).find((r) => r.id === 'flood');
    expect(flood?.subLabel).toBe('Acme Group › Acme UK › Water');
  });
  it('returns both duplicate-named units with distinct paths', () =>
    expect(searchCrm('finance', src).map((r) => r.subLabel)).toEqual([
      'Acme Group › Acme UK',
      'Riverside Authority',
    ]));
  it('ignores accents when matching people', () =>
    expect(searchCrm('zoe', src)).toMatchObject([{ kind: 'person', id: 'p1' }]));
  it('excludes archived records', () => {
    expect(searchCrm('old water', src)).toEqual([]);
    expect(searchCrm('archie', src)).toEqual([]);
  });
  it('respects the limit', () => expect(searchCrm('a', src, 2)).toHaveLength(2));
  it('returns nothing for a blank query', () => expect(searchCrm('   ', src)).toEqual([]));
});
