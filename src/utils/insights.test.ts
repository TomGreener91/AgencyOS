import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import { approvedQuote, proj } from '@/test/crmFixtures';
import type {
  ActionItem,
  Client,
  ConfigItem,
  Engagement,
  LevelHistoryEntry,
  Project,
  Stakeholder,
} from '@/types';
import { periodRange } from '@/utils/date';
import {
  activityByField,
  activityByStaff,
  activityByType,
  computeKpis,
  levelMovement,
  mapPoints,
  medianDaysToFirstMeeting,
  peopleByField,
  pipelineByField,
  pipelineSummary,
  relationshipSpread,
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

const change = (
  subjectId: string,
  from: number | undefined,
  to: number,
  date: string,
): LevelHistoryEntry => ({
  id: `${subjectId}-${date}`,
  subjectType: 'stakeholder',
  subjectId,
  level: 'relationship',
  ...(from !== undefined ? { from } : {}),
  to,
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

const data: InsightsData = {
  actions: [
    action('x', '2026-11-20', {
      clientId: 'uk',
      stakeholderIds: ['p1'],
      completedAt: '2026-11-19T10:00:00.000Z',
    }),
    action('y', '2026-11-25', { clientId: 'uk', stakeholderIds: ['p2'], ownerId: 'st_2' }),
  ],
  index: buildOrgIndex([
    unit('grp', { relationship: 'internal' }),
    unit('uk', { parentId: 'grp', fields: { market: ['mkt_uk'] } }),
    unit('riv', { relationship: 'external', importanceLevel: 4, relationshipLevel: 1 }),
  ]),
  stakeholders: [
    person('p1', 'uk', {
      relationshipLevel: 3,
      importanceLevel: 4,
      fields: { market: ['mkt_uk'] },
      ownerId: 'st_1',
      cadence: 'monthly',
      lastTouchpointAt: '2026-11-20',
    }),
    person('p2', 'uk', { relationshipLevel: 1, lastTouchpointAt: '2026-11-05' }),
    person('p3', 'riv', {
      relationshipLevel: 1,
      importanceLevel: 2,
      lastTouchpointAt: '2026-11-12',
    }),
    person('p4', 'riv', { fields: { market: ['mkt_eu'] } }),
  ],
  engagements: [
    tp('e1', '2026-11-03', 'intro', 'uk', {
      stakeholderIds: ['p1'],
      internalAttendeeIds: ['st_1'],
    }),
    tp('e2', '2026-11-17', 'meeting', 'uk', {
      stakeholderIds: ['p1'],
      internalAttendeeIds: ['st_1', 'st_2'],
    }),
    tp('e3', '2026-11-05', 'intro', 'uk', {
      stakeholderIds: ['p2'],
      internalAttendeeIds: ['st_2'],
    }),
    tp('e4', '2026-10-10', 'call', 'riv', { stakeholderIds: ['p3'] }),
    tp('e5', '2026-11-12', 'call', 'riv', { stakeholderIds: ['p3'] }),
  ],
  projects: [
    project('projA', 'uk'),
    project('projB', 'riv'),
    proj({
      id: 'o1',
      clientId: 'uk',
      createdAt: '2026-11-04T10:00:00.000Z',
      involvedAt: '2026-11-10',
      stakeholderIds: ['p1'],
      estimatedBudgetValue: 50000,
      leadTypeId: 'lt_pursuit',
    }),
    proj({
      id: 'o2',
      clientId: 'riv',
      createdAt: '2026-11-15T10:00:00.000Z',
      stakeholderIds: ['p3'],
    }),
    proj({
      id: 'o3',
      clientId: 'uk',
      status: 'Closed',
      closureType: 'Won',
      createdAt: '2026-11-20T10:00:00.000Z',
      stakeholderIds: [],
    }),
    proj({ id: 'o4', clientId: 'uk', createdAt: '2026-09-01T10:00:00.000Z' }),
  ],
  quotes: [approvedQuote('projA', 15000), approvedQuote('projB', 4000)],
  levelHistory: [
    change('p1', undefined, 1, '2026-10-01'),
    change('p1', 1, 3, '2026-11-17'),
    change('p2', 2, 1, '2026-11-05'),
    change('p3', undefined, 1, '2026-11-02'),
  ],
  touchpointTypes: new Map<string, ConfigItem>([
    ['intro', { id: 'intro', name: 'Intro', order: 1, attrs: { countsAsIntroduction: true } }],
    ['meeting', { id: 'meeting', name: 'Meeting', order: 2, attrs: { countsAsMeeting: true } }],
    ['call', { id: 'call', name: 'Call', order: 3 }],
  ]),
  settings: DEFAULT_CRM_SETTINGS,
};

describe('computeKpis', () => {
  const kpis = computeKpis(data, nov, now);
  it('counts people and active relationships', () =>
    expect([kpis.activeStakeholders, kpis.activeRelationships]).toEqual([4, 3]));
  it('counts identified vs influenced and introductions', () =>
    expect([kpis.projectsIdentified, kpis.projectsInfluenced, kpis.introductions]).toEqual([
      3, 1, 2,
    ]));
  it('computes next-step completion', () => expect(kpis.nextStepCompletion).toBe(0.5));
  it('sums the estimated value of influenced projects', () =>
    expect(kpis.valueInfluenced).toBe(50000));
  it('returns null completion when nothing was due', () =>
    expect(computeKpis({ ...data, actions: [] }, nov, now).nextStepCompletion).toBeNull());
});

describe('relationshipSpread', () => {
  it('counts active people at each relationship level, plus those not rated', () =>
    expect(relationshipSpread(data)).toEqual({
      levels: [0, 2, 0, 1, 0, 0],
      unset: 1,
    }));
});

describe('levelMovement', () => {
  it('counts relationships that moved up or down in the period, ignoring first ratings', () =>
    expect(levelMovement(data, nov)).toEqual({ up: 1, down: 1 }));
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
  it('counts touchpoints by a custom field, from the people, then the unit, then none', () =>
    expect(
      activityByField(data, nov, {
        id: 'market',
        name: 'Market',
        kind: 'single',
        appliesTo: ['stakeholder', 'organisation'],
        inheritInTree: true,
        order: 1,
      }),
    ).toEqual([
      { valueId: 'mkt_uk', total: 3 },
      { valueId: 'none', total: 1 },
    ]));
});

describe('topOrganisations', () => {
  it('ranks top-level organisations by revenue', () =>
    expect(topOrganisations(data, { depth: 0, metric: 'revenue', limit: 2, now })).toEqual([
      { clientId: 'grp', value: 15000 },
      { clientId: 'riv', value: 4000 },
    ]));
  it('ranks by organisation importance, skipping unrated', () =>
    expect(topOrganisations(data, { depth: 0, metric: 'importance', limit: 5, now })).toEqual([
      { clientId: 'riv', value: 4 },
    ]));
});

describe('mapPoints', () => {
  it('plots importance across and relationship up on 0–1 axes, omitting the unrated', () => {
    const points = mapPoints(data, now);
    expect(points.map((p) => p.stakeholderId)).toEqual(['p1', 'p3']);
    expect(points[0]).toMatchObject({ x: 0.8, y: 0.6 });
  });
});

describe('scopeInsightsData', () => {
  it('scopes data to an organisation subtree', () => {
    const scoped = scopeInsightsData(data, { scope: 'riv', subUnits: true });
    expect(scoped.stakeholders.map((s) => s.id)).toEqual(['p3', 'p4']);
    expect(scoped.engagements.map((e) => e.id)).toEqual(['e4', 'e5']);
    expect(scoped.projects.map((p) => p.id)).toEqual(['projB', 'o2']);
  });
  it('leaves data untouched without filters', () =>
    expect(scopeInsightsData(data, { subUnits: true }).stakeholders).toHaveLength(4));
});

const marketField = {
  id: 'market',
  name: 'Market',
  kind: 'single' as const,
  appliesTo: ['stakeholder' as const, 'organisation' as const],
  inheritInTree: true,
  order: 1,
};

describe('activityByType', () => {
  it('counts touchpoints per type in the period, busiest first', () =>
    expect(activityByType(data, nov)).toEqual([
      { valueId: 'intro', total: 2 },
      { valueId: 'call', total: 1 },
      { valueId: 'meeting', total: 1 },
    ]));
});

describe('peopleByField', () => {
  it('counts active people per value, using their unit’s answer when they have none', () =>
    expect(peopleByField(data, marketField)).toEqual([
      { valueId: 'mkt_uk', total: 2 },
      { valueId: 'mkt_eu', total: 1 },
      { valueId: 'none', total: 1 },
    ]));
});

describe('pipelineByField', () => {
  it('totals the estimated value of projects being pursued per value', () =>
    expect(pipelineByField(data, marketField)).toEqual([
      { valueId: 'mkt_uk', total: 50000 },
      { valueId: 'none', total: 0 },
    ]));
});

describe('pipelineSummary', () => {
  it('summarises projects being pursued, their value, single-threading and lead type', () =>
    expect(pipelineSummary(data)).toEqual({
      openCount: 3,
      openValue: 50000,
      singleThreaded: 3,
      byLeadType: [
        { leadTypeId: 'none', count: 2, value: 0 },
        { leadTypeId: 'lt_pursuit', count: 1, value: 50000 },
      ],
    }));
});
