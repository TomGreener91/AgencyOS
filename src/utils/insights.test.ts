import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import { approvedQuote, opp } from '@/test/crmFixtures';
import type {
  Client,
  ConfigItem,
  Engagement,
  Project,
  ScoringModel,
  StageHistoryEntry,
  Stakeholder,
} from '@/types';
import { periodRange } from '@/utils/date';
import {
  activityByMarket,
  activityByStaff,
  computeFunnel,
  computeKpis,
  mapPoints,
  medianDaysToFirstMeeting,
  scopeInsightsData,
  topOrganisations,
  type InsightsData,
} from '@/utils/insights';
import { buildOrgIndex } from '@/utils/orgTree';

const now = new Date(2026, 10, 27, 12);
const nov = periodRange('month', now);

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

const tp = (
  id: string,
  date: string,
  typeId: string,
  clientId: string,
  extra: Partial<Engagement> = {},
): Engagement => ({
  id,
  clientId,
  date,
  typeId,
  subject: id,
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  ...extra,
});

const stage = (stakeholderId: string, toStageId: string, date: string): StageHistoryEntry => ({
  id: `${stakeholderId}-${toStageId}`,
  stakeholderId,
  toStageId,
  changedAt: `${date}T10:00:00.000Z`,
  changedBy: 'st_1',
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

const model: ScoringModel = {
  dimensions: [
    {
      id: 'rel',
      kind: 'rating',
      name: 'Relationship',
      appliesTo: ['stakeholder'],
      scale: { min: 0, max: 5, labels: {} },
      color: 'green',
    },
    {
      id: 'inf',
      kind: 'composite',
      name: 'Influence',
      appliesTo: ['stakeholder'],
      factors: ['a', 'b', 'c', 'd'].map((f) => ({ id: f, name: f, lowLabel: '', highLabel: '' })),
      factorScale: { min: 1, max: 5, labels: {} },
      tiers: [{ id: 't1', name: 'Tier 1', minTotal: 16, color: 'purple' }],
      color: 'purple',
    },
    {
      id: 'acct',
      kind: 'rating',
      name: 'Account',
      appliesTo: ['organisation'],
      scale: { min: 0, max: 5, labels: {} },
      color: 'blue',
    },
  ],
  map: { xDimensionId: 'rel', yDimensionId: 'inf', quadrantLabels: ['a', 'b', 'c', 'd'] },
  opportunityValueScale: { min: 0, max: 5, labels: {} },
};

const journeyStages: ConfigItem[] = ['identified', 'contacted', 'met', 'engaged', 'advocate'].map(
  (id, i) => ({ id, name: id, order: i + 1 }),
);

const data: InsightsData = {
  index: buildOrgIndex([
    unit('grp', { relationship: 'internal' }),
    unit('uk', { parentId: 'grp', marketId: 'mkt_uk' }),
    unit('riv', {
      relationship: 'external',
      latestScore: {
        id: 's',
        values: { acct: 4 },
        factorValues: {},
        totals: {},
        tierIds: {},
        scoredAt: '',
        scoredBy: '',
      },
    }),
  ]),
  stakeholders: [
    person('p1', 'uk', {
      journeyStageId: 'met',
      marketId: 'mkt_uk',
      ownerId: 'st_1',
      cadence: 'monthly',
      lastTouchpointAt: '2026-11-20',
      latestScore: {
        id: 's1',
        values: { rel: 4 },
        factorValues: {},
        totals: { inf: 16 },
        tierIds: { inf: 't1' },
        scoredAt: '',
        scoredBy: '',
      },
    }),
    person('p2', 'uk', { journeyStageId: 'contacted', lastTouchpointAt: '2026-11-05' }),
    person('p3', 'riv', { journeyStageId: 'identified', lastTouchpointAt: '2026-11-12' }),
    person('p4', 'riv', { journeyStageId: 'identified', marketId: 'mkt_eu' }),
  ],
  engagements: [
    tp('e1', '2026-11-03', 'intro', 'uk', {
      stakeholderIds: ['p1'],
      internalAttendeeIds: ['st_1'],
    }),
    tp('e2', '2026-11-17', 'meeting', 'uk', {
      stakeholderIds: ['p1'],
      internalAttendeeIds: ['st_1', 'st_2'],
      nextStep: {
        text: 'x',
        dueDate: '2026-11-20',
        ownerId: 'st_1',
        completedAt: '2026-11-19T10:00:00.000Z',
      },
    }),
    tp('e3', '2026-11-05', 'intro', 'uk', {
      stakeholderIds: ['p2'],
      internalAttendeeIds: ['st_2'],
      nextStep: { text: 'y', dueDate: '2026-11-25', ownerId: 'st_2' },
    }),
    tp('e4', '2026-10-10', 'call', 'riv', { stakeholderIds: ['p3'] }),
    tp('e5', '2026-11-12', 'call', 'riv', { stakeholderIds: ['p3'] }),
  ],
  opportunities: [
    opp({
      id: 'o1',
      clientId: 'uk',
      createdAt: '2026-11-04T10:00:00.000Z',
      involvedAt: '2026-11-10',
      stakeholderIds: ['p1'],
      valueScore: 4,
      estimatedValue: 50000,
    }),
    opp({
      id: 'o2',
      clientId: 'riv',
      createdAt: '2026-11-15T10:00:00.000Z',
      stakeholderIds: ['p3'],
    }),
    opp({
      id: 'o3',
      clientId: 'uk',
      stageId: 'won',
      createdAt: '2026-11-20T10:00:00.000Z',
      stakeholderIds: [],
    }),
    opp({ id: 'o4', clientId: 'uk', createdAt: '2026-09-01T10:00:00.000Z' }),
  ],
  projects: [project('projA', 'uk'), project('projB', 'riv')],
  quotes: [approvedQuote('projA', 15000), approvedQuote('projB', 4000)],
  opportunityStages: new Map<string, ConfigItem>([
    ['open', { id: 'open', name: 'Open', order: 1, category: 'open' }],
    ['won', { id: 'won', name: 'Won', order: 2, category: 'won' }],
  ]),
  tierDimensionId: 'inf',
  stageHistory: [
    stage('p1', 'identified', '2026-11-01'),
    stage('p2', 'identified', '2026-11-01'),
    stage('p3', 'identified', '2026-11-02'),
    stage('p4', 'identified', '2026-11-02'),
    stage('p1', 'contacted', '2026-11-03'),
    stage('p2', 'contacted', '2026-11-05'),
    stage('p1', 'met', '2026-11-17'),
  ],
  journeyStages,
  touchpointTypes: new Map<string, ConfigItem>([
    ['intro', { id: 'intro', name: 'Intro', order: 1, attrs: { countsAsIntroduction: true } }],
    ['meeting', { id: 'meeting', name: 'Meeting', order: 2, attrs: { countsAsMeeting: true } }],
    ['call', { id: 'call', name: 'Call', order: 3 }],
  ]),
  settings: DEFAULT_CRM_SETTINGS,
  scoringModel: model,
};

describe('computeKpis', () => {
  const kpis = computeKpis(data, nov, now);
  it('counts people and active relationships', () =>
    expect([kpis.activeStakeholders, kpis.activeRelationships]).toEqual([4, 3]));
  it('counts identified vs influenced and introductions', () =>
    expect([
      kpis.opportunitiesIdentified,
      kpis.opportunitiesInfluenced,
      kpis.introductions,
    ]).toEqual([3, 1, 2]));
  it('computes next-step completion', () => expect(kpis.nextStepCompletion).toBe(0.5));
  it('sums value influenced', () => expect(kpis.valueInfluenced).toBe(4));
  it('returns null completion when nothing was due', () =>
    expect(
      computeKpis({ ...data, engagements: [], opportunities: [] }, nov, now).nextStepCompletion,
    ).toBeNull());
});

describe('computeFunnel', () => {
  it('builds stage counts and conversions in order', () =>
    expect(
      computeFunnel(data, nov).map((s) => [
        s.stageId,
        s.current,
        s.enteredInPeriod,
        s.conversionFromPrevious,
      ]),
    ).toEqual([
      ['identified', 2, 4, null],
      ['contacted', 1, 2, 0.5],
      ['met', 1, 1, 0.5],
      ['engaged', 0, 0, 0],
      ['advocate', 0, 0, null],
    ]));
});

describe('medianDaysToFirstMeeting', () => {
  it('takes the median days to first meeting', () =>
    expect(medianDaysToFirstMeeting(data)).toBe(14));
  it('returns null without meetings', () =>
    expect(
      medianDaysToFirstMeeting({
        ...data,
        engagements: data.engagements.filter((e) => e.typeId !== 'meeting'),
      }),
    ).toBeNull());
});

describe('activity', () => {
  it('counts touchpoints and introductions by staff', () =>
    expect(activityByStaff(data, nov)).toEqual([
      { staffId: 'st_1', touchpoints: 2, introductions: 1 },
      { staffId: 'st_2', touchpoints: 2, introductions: 1 },
    ]));
  it('counts touchpoints by market, falling back to the unit and then none', () =>
    expect(activityByMarket(data, nov)).toEqual([
      { marketId: 'mkt_uk', touchpoints: 3 },
      { marketId: 'none', touchpoints: 1 },
    ]));
});

describe('topOrganisations', () => {
  it('ranks top-level organisations by revenue', () =>
    expect(topOrganisations(data, { depth: 0, metric: 'revenue', limit: 2, now })).toEqual([
      { clientId: 'grp', value: 15000 },
      { clientId: 'riv', value: 4000 },
    ]));
  it('ranks by account importance, skipping unscored', () =>
    expect(topOrganisations(data, { depth: 0, metric: 'importance', limit: 5, now })).toEqual([
      { clientId: 'riv', value: 4 },
    ]));
});

describe('mapPoints', () => {
  it('plots scored people on 0–1 axes and omits the unscored', () => {
    const points = mapPoints(data, now);
    expect(points.map((p) => p.stakeholderId)).toEqual(['p1']);
    expect(points[0]).toMatchObject({ x: 0.8, y: 0.75, tierId: 't1' });
  });
});

describe('scopeInsightsData', () => {
  it('scopes data to an organisation subtree', () => {
    const scoped = scopeInsightsData(data, { scope: 'riv', subUnits: true });
    expect(scoped.stakeholders.map((s) => s.id)).toEqual(['p3', 'p4']);
    expect(scoped.engagements.map((e) => e.id)).toEqual(['e4', 'e5']);
    expect(scoped.opportunities.map((o) => o.id)).toEqual(['o2']);
  });
  it('leaves data untouched without filters', () =>
    expect(scopeInsightsData(data, { subUnits: true }).stakeholders).toHaveLength(4));
});
