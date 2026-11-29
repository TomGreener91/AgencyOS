import { describe, expect, it } from 'vitest';
import { approvedQuote, proj } from '@/test/crmFixtures';
import type { ActionItem, Client, Engagement, Project, Stakeholder } from '@/types';
import { computeOrgRollup, countsByUnit, type RollupData } from '@/utils/orgRollups';
import { buildOrgIndex } from '@/utils/orgTree';

const unit = (id: string, extra: Partial<Client> = {}): Client => ({
  id,
  name: id,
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

const project = (id: string, clientId: string): Project => ({
  id,
  clientId,
  name: id,
  description: '',
  status: 'Active',
  startDate: '2026-01-01',
  dueDate: '',
  defaultUpliftMultiplier: 1,
});

const engagements: Engagement[] = [
  {
    id: 't1',
    clientId: 'flood',
    date: '2026-11-05',
    subject: '',
    notes: '',
    internalAttendeeIds: [],
    externalAttendeeNames: [],
    stakeholderIds: ['p2'],
  },
  {
    id: 't2',
    clientId: 'riv',
    date: '2026-11-25',
    subject: '',
    notes: '',
    internalAttendeeIds: [],
    externalAttendeeNames: [],
    stakeholderIds: ['p4'],
  },
];

const pipeline: Project[] = [
  proj({
    id: 'o1',
    clientId: 'water',
    estimatedBudgetValue: 50000,
    stakeholderIds: ['p2'],
    involvedAt: '2026-11-10',
  }),
  proj({
    id: 'o2',
    clientId: 'uk',
    status: 'Quoting',
    estimatedBudgetValue: 30000,
    stakeholderIds: [],
  }),
  proj({
    id: 'o3',
    clientId: 'flood',
    status: 'Closed',
    closureType: 'Won',
    estimatedBudgetValue: 999,
  }),
  proj({ id: 'o4', clientId: 'riv', estimatedBudgetValue: 7 }),
];

const action = (id: string, dueDate: string, extra: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: id,
  dueDate,
  ownerId: 'st_1',
  stakeholderIds: [],
  createdAt: '',
  createdBy: '',
  ...extra,
});

const data: RollupData = {
  actions: [
    action('chase', '2026-11-01', { clientId: 'flood', stakeholderIds: ['p2'] }),
    action('later', '2026-12-30', { clientId: 'uk' }),
    action('done', '2026-11-02', { clientId: 'uk', completedAt: '2026-11-02T10:00:00.000Z' }),
    action('elsewhere', '2026-11-01', { clientId: 'riv' }),
  ],
  index: buildOrgIndex([
    unit('grp', { relationship: 'internal' }),
    unit('uk', { parentId: 'grp' }),
    unit('water', { parentId: 'uk' }),
    unit('flood', { parentId: 'water' }),
    unit('fin1', { parentId: 'uk' }),
    unit('arch', { parentId: 'uk', archived: true }),
    unit('riv'),
  ]),
  stakeholders: [
    person('p1', 'uk', {
      isMainContact: true,
      relationshipLevel: 3,
      importanceLevel: 5,
      ownerId: 'st_1',
      lastTouchpointAt: '2026-11-20',
    }),
    person('p2', 'flood', { relationshipLevel: 2, ownerId: 'st_2' }),
    person('p3', 'water', { isMainContact: true }),
    person('p4', 'riv'),
    person('p5', 'fin1', { archived: true, isMainContact: true }),
  ],
  engagements,
  projects: [project('prjA', 'flood'), project('prjB', 'riv'), ...pipeline],
  quotes: [approvedQuote('prjA', 15000), approvedQuote('prjB', 4000)],
};

const now = new Date(2026, 10, 27, 12);
const all = { includeDescendants: true, now };

describe('computeOrgRollup', () => {
  it('rolls up revenue from projects anywhere in the subtree', () =>
    expect(computeOrgRollup('uk', data, all).revenue).toBe(15000));
  it('scopes to this unit only on request', () =>
    expect(computeOrgRollup('uk', data, { ...all, includeDescendants: false }).peopleCount).toBe(
      1,
    ));
  it('reports coverage of active sub-units', () =>
    expect(computeOrgRollup('uk', data, all).coverage).toEqual({ covered: 2, total: 3 }));
  it('returns null coverage for leaves', () =>
    expect(computeOrgRollup('flood', data, all).coverage).toBeNull());
  it('buckets people by importance level, including unrated', () =>
    expect(computeOrgRollup('grp', data, all).peopleByImportance).toEqual({ '5': 1, unset: 2 }));
  it('buckets people by relationship level, including unrated', () =>
    expect(computeOrgRollup('grp', data, all).peopleByRelationship).toEqual({
      '3': 1,
      '2': 1,
      unset: 1,
    }));
  it('counts projects still being pursued, their value and influenced projects', () => {
    const r = computeOrgRollup('grp', data, all);
    expect([r.openPipelineCount, r.pipelineValue, r.influencedCount]).toEqual([2, 80000, 1]);
  });
  it('lists active main contacts across the subtree', () =>
    expect(computeOrgRollup('grp', data, all).mainContactIds).toEqual(['p1', 'p3']));
  it('tracks last touch, overdue steps and owners', () => {
    const r = computeOrgRollup('grp', data, all);
    expect(r.lastTouchedAt).toBe('2026-11-20');
    expect(r.overdueNextSteps).toBe(1);
    expect(r.ownerIds).toEqual(['st_1', 'st_2']);
  });
  it('counts touchpoints within a period', () => {
    const period = { start: new Date(2026, 10, 1), end: new Date(2026, 10, 30, 23, 59, 59, 999) };
    expect(computeOrgRollup('grp', data, { ...all, period }).touchpointsInPeriod).toBe(1);
    expect(computeOrgRollup('riv', data, { ...all, period }).touchpointsInPeriod).toBe(1);
  });
});

describe('countsByUnit', () => {
  it('matches the roll-up people count', () =>
    expect(countsByUnit(data).get('uk')?.people).toBe(
      computeOrgRollup('uk', data, all).peopleCount,
    ));
  it('includes projects being pursued and last touch per subtree', () => {
    expect(countsByUnit(data).get('grp')).toEqual({
      people: 3,
      openPipeline: 2,
      lastTouchedAt: '2026-11-20',
    });
    expect(countsByUnit(data).get('riv')).toEqual({
      people: 1,
      openPipeline: 1,
      lastTouchedAt: '2026-11-25',
    });
  });
});
