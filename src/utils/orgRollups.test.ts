import { describe, expect, it } from 'vitest';
import { approvedQuote, opp } from '@/test/crmFixtures';
import type { Client, ConfigItem, Engagement, Opportunity, Project, Stakeholder } from '@/types';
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

const tier = (tierId: string) => ({
  id: 's',
  values: {},
  factorValues: {},
  totals: {},
  tierIds: { influence: tierId },
  scoredAt: '',
  scoredBy: '',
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
    nextStep: { text: 'Chase', dueDate: '2026-11-01', ownerId: 'st_1' },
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

const opportunities: Opportunity[] = [
  opp({
    id: 'o1',
    clientId: 'water',
    estimatedValue: 50000,
    stakeholderIds: ['p2'],
    involvedAt: '2026-11-10',
  }),
  opp({
    id: 'o2',
    clientId: 'uk',
    estimatedValue: 30000,
    stakeholderIds: [],
    nextStep: { text: 'Later', dueDate: '2026-12-30', ownerId: 'st_1' },
  }),
  opp({ id: 'o3', clientId: 'flood', stageId: 'won', estimatedValue: 999 }),
  opp({ id: 'o4', clientId: 'riv', estimatedValue: 7 }),
];

const data: RollupData = {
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
      journeyStageId: 'met',
      latestScore: tier('t1'),
      ownerId: 'st_1',
      lastTouchpointAt: '2026-11-20',
    }),
    person('p2', 'flood', { journeyStageId: 'engaged', ownerId: 'st_2' }),
    person('p3', 'water', { isMainContact: true }),
    person('p4', 'riv'),
    person('p5', 'fin1', { archived: true, isMainContact: true }),
  ],
  opportunities,
  engagements,
  projects: [project('prjA', 'flood'), project('prjB', 'riv')],
  quotes: [approvedQuote('prjA', 15000), approvedQuote('prjB', 4000)],
  opportunityStages: new Map<string, ConfigItem>([
    ['open', { id: 'open', name: 'Open', order: 1, category: 'open' }],
    ['won', { id: 'won', name: 'Won', order: 2, category: 'won' }],
  ]),
  tierDimensionId: 'influence',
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
  it('buckets people by tier including unscored', () =>
    expect(computeOrgRollup('grp', data, all).peopleByTier).toEqual({ t1: 1, unscored: 2 }));
  it('buckets people by stage including none', () =>
    expect(computeOrgRollup('grp', data, all).peopleByStage).toEqual({
      met: 1,
      engaged: 1,
      none: 1,
    }));
  it('counts open pipeline and influenced opportunities', () => {
    const r = computeOrgRollup('grp', data, all);
    expect([r.openOpportunityCount, r.pipelineValue, r.influencedCount]).toEqual([2, 80000, 1]);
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
  it('includes open opportunities and last touch per subtree', () => {
    expect(countsByUnit(data).get('grp')).toEqual({
      people: 3,
      openOpportunities: 2,
      lastTouchedAt: '2026-11-20',
    });
    expect(countsByUnit(data).get('riv')).toEqual({
      people: 1,
      openOpportunities: 1,
      lastTouchedAt: '2026-11-25',
    });
  });
});
