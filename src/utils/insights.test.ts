import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import { proj } from '@/test/crmFixtures';
import type { ActionItem, Organisation, ConfigItem, Touchpoint, Project, Person } from '@/types';
import { periodRange } from '@/utils/date';
import {
  activityByField,
  activityByStaff,
  activityByType,
  activityKpis,
  scopeInsightsRecords,
  type InsightsRecords,
} from '@/test/insightsReference';
import {
  computeKpis,
  mapPoints,
  medianDaysToFirstMeeting,
  peopleByField,
  pipelineByField,
  pipelineOutcomes,
  pipelineSummary,
  relationshipSpread,
  scopeActions,
  scopeInsightsData,
  topConverters,
  topOrganisations,
  topPeople,
} from '@/utils/insights';
import { buildOrgIndex } from '@/utils/orgTree';

const now = new Date(2026, 10, 27, 12);
const nov = periodRange('month', now);

const unit = (id: string, extra: Partial<Organisation> = {}): Organisation => ({
  id,
  name: id,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  ...extra,
});

const person = (id: string, organisationId: string, extra: Partial<Person> = {}): Person => ({
  id,
  fullName: id,
  organisationId,
  isMainContact: false,
  sectorIds: [],
  supportingOwnerIds: [],
  tagIds: [],
  connections: [],
  playbook: {},
  links: [],
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  ...extra,
});

const tp = (
  id: string,
  date: string,
  typeId: string,
  organisationId: string,
  extra: Partial<Touchpoint> = {},
): Touchpoint => ({
  id,
  organisationId,
  date,
  typeId,
  subject: id,
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  ...extra,
});

const project = (id: string, organisationId: string, approvedRevenue: number): Project => ({
  id,
  organisationId,
  name: id,
  description: '',
  status: 'Active',
  startDate: '2026-01-01',
  dueDate: '',
  defaultUpliftMultiplier: 1,
  approvedRevenue,
});

const action = (id: string, dueDate: string, extra: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: id,
  dueDate,
  ownerId: 'st_1',
  personIds: [],
  createdAt: '',
  createdBy: '',
  ...extra,
});

const data: InsightsRecords = {
  actions: [
    action('x', '2026-11-20', {
      organisationId: 'uk',
      personIds: ['p1'],
      completedAt: '2026-11-19T10:00:00.000Z',
    }),
    action('y', '2026-11-25', { organisationId: 'uk', personIds: ['p2'], ownerId: 'st_2' }),
  ],
  index: buildOrgIndex([
    unit('grp', { relationship: 'internal' }),
    unit('uk', { parentId: 'grp', fields: { market: ['mkt_uk'] } }),
    unit('riv', { relationship: 'external', importanceLevel: 4, relationshipLevel: 1 }),
  ]),
  people: [
    person('p1', 'uk', {
      relationshipLevel: 3,
      importanceLevel: 4,
      fields: { market: ['mkt_uk'] },
      ownerId: 'st_1',
      cadence: 'monthly',
      lastTouchpointAt: '2026-11-20',
      firstTouchpointAt: '2026-11-03',
      firstMeetingAt: '2026-11-17',
    }),
    person('p2', 'uk', {
      relationshipLevel: 1,
      lastTouchpointAt: '2026-11-05',
      firstTouchpointAt: '2026-11-05',
    }),
    person('p3', 'riv', {
      relationshipLevel: 1,
      importanceLevel: 2,
      lastTouchpointAt: '2026-11-12',
      firstTouchpointAt: '2026-10-10',
    }),
    person('p4', 'riv', { fields: { market: ['mkt_eu'] } }),
  ],
  touchpoints: [
    tp('e1', '2026-11-03', 'intro', 'uk', {
      personIds: ['p1'],
      internalAttendeeIds: ['st_1'],
    }),
    tp('e2', '2026-11-17', 'meeting', 'uk', {
      personIds: ['p1'],
      internalAttendeeIds: ['st_1', 'st_2'],
    }),
    tp('e3', '2026-11-05', 'intro', 'uk', {
      personIds: ['p2'],
      internalAttendeeIds: ['st_2'],
    }),
    tp('e4', '2026-10-10', 'call', 'riv', { personIds: ['p3'] }),
    tp('e5', '2026-11-12', 'call', 'riv', { personIds: ['p3'] }),
  ],
  projects: [
    project('projA', 'uk', 15000),
    project('projB', 'riv', 4000),
    proj({
      id: 'o1',
      organisationId: 'uk',
      createdAt: '2026-11-04T10:00:00.000Z',
      personIds: ['p1'],
      estimatedBudgetValue: 50000,
    }),
    proj({
      id: 'o2',
      organisationId: 'riv',
      createdAt: '2026-11-15T10:00:00.000Z',
      personIds: ['p3'],
    }),
    proj({
      id: 'o3',
      organisationId: 'uk',
      status: 'Closed',
      closureType: 'Won',
      createdAt: '2026-11-20T10:00:00.000Z',
      decidedAt: '2026-11-21T10:00:00.000Z',
      estimatedBudgetValue: 8000,
      personIds: [],
    }),
    proj({ id: 'o4', organisationId: 'uk', createdAt: '2026-09-01T10:00:00.000Z' }),
  ],
  touchpointTypes: new Map<string, ConfigItem>([
    ['intro', { id: 'intro', name: 'Intro', order: 1, attrs: { countsAsIntroduction: true } }],
    ['meeting', { id: 'meeting', name: 'Meeting', order: 2, attrs: { countsAsMeeting: true } }],
    ['call', { id: 'call', name: 'Call', order: 3 }],
  ]),
  settings: DEFAULT_CRM_SETTINGS,
};

describe('computeKpis', () => {
  const kpis = computeKpis(data, now);
  it('counts people, those contacted recently and those going cold', () =>
    expect([kpis.activePeople, kpis.activeRelationships, kpis.goingCold]).toEqual([4, 3, 1]));
});

describe('pipelineOutcomes', () => {
  it('counts projects added in the period and their estimated value', () => {
    const outcomes = pipelineOutcomes(data, nov);
    expect([outcomes.newCount, outcomes.newValue]).toEqual([3, 58000]);
  });

  it('counts projects won in the period, valued by approved quotes or else the estimate', () => {
    const outcomes = pipelineOutcomes(data, nov);
    expect([outcomes.wonCount, outcomes.wonValue]).toEqual([1, 8000]);
  });

  it('works out the win rate over won and lost, leaving cancelled out', () => {
    const decided = (id: string, closureType: 'Won' | 'Lost' | 'Cancelled') =>
      proj({
        id,
        status: 'Closed',
        closureType,
        decidedAt: '2026-11-10T09:00:00.000Z',
        createdAt: '2026-06-01T09:00:00.000Z',
      });
    const outcomes = pipelineOutcomes(
      {
        ...data,
        projects: [decided('w', 'Won'), decided('l', 'Lost'), decided('c', 'Cancelled')],
      },
      nov,
    );
    expect([outcomes.wonCount, outcomes.lostCount, outcomes.winRate]).toEqual([1, 1, 0.5]);
  });

  it('has no win rate when nothing was decided in the period', () =>
    expect(pipelineOutcomes({ ...data, projects: [] }, nov).winRate).toBeNull());
});

describe('topPeople', () => {
  it('ranks people by the value won through them in the period', () =>
    expect(topPeople(data, nov, { metric: 'revenue', limit: 5 })).toEqual([]));

  it('ranks people by the open pipeline of their projects', () =>
    expect(topPeople(data, nov, { metric: 'pipeline', limit: 5 })).toEqual([
      { personId: 'p1', value: 50000 },
    ]));
});

describe('topConverters', () => {
  const closed = (
    id: string,
    closureType: 'Won' | 'Lost' | 'Cancelled',
    decidedAt: string,
    extra: Partial<Project>,
  ) => proj({ id, status: 'Closed', closureType, decidedAt, ...extra });
  const converters = {
    ...data,
    projects: [
      closed('w1', 'Won', '2026-11-05T09:00:00.000Z', {
        personIds: ['p1', 'p2'],
        approvedRevenue: 9000,
      }),
      closed('w2', 'Won', '2026-11-12T09:00:00.000Z', {
        personIds: ['p2'],
        estimatedBudgetValue: 4000,
      }),
      closed('w0', 'Won', '2026-08-12T09:00:00.000Z', {
        personIds: ['p3'],
        approvedRevenue: 70000,
      }),
      closed('l1', 'Lost', '2026-11-12T09:00:00.000Z', {
        personIds: ['p3'],
        estimatedBudgetValue: 99000,
      }),
      closed('c1', 'Cancelled', '2026-11-12T09:00:00.000Z', {
        personIds: ['p3'],
        approvedRevenue: 5000,
      }),
      proj({ id: 'o1', personIds: ['p3'], estimatedBudgetValue: 50000 }),
    ],
  };

  it('ranks people by the value won through them in the period', () =>
    expect(topConverters(converters, nov, { measure: 'value', limit: 5 })).toEqual([
      { personId: 'p2', value: 13000 },
      { personId: 'p1', value: 9000 },
    ]));

  it('ranks people by how many projects were won through them in the period', () =>
    expect(topConverters(converters, nov, { measure: 'count', limit: 5 })).toEqual([
      { personId: 'p2', value: 2 },
      { personId: 'p1', value: 1 },
    ]));
});

describe('activityKpis (parity reference)', () => {
  it('counts introductions', () => expect(activityKpis(data, nov).introductions).toBe(2));
  it('computes next-step completion', () =>
    expect(activityKpis(data, nov).nextStepCompletion).toBe(0.5));
  it('returns null completion when nothing was due', () =>
    expect(activityKpis({ ...data, actions: [] }, nov).nextStepCompletion).toBeNull());
});

describe('relationshipSpread', () => {
  it('counts active people at each relationship level, plus those not rated', () =>
    expect(relationshipSpread(data)).toEqual({
      levels: [0, 2, 0, 1, 0, 0],
      unset: 1,
    }));
});

describe('medianDaysToFirstMeeting', () => {
  it('takes the median days to first meeting', () =>
    expect(medianDaysToFirstMeeting(data, nov)).toBe(14));
  it('counts only first meetings in the period', () =>
    expect(medianDaysToFirstMeeting(data, periodRange('month', new Date(2026, 9, 15)))).toBeNull());
  it('returns null without meetings', () =>
    expect(
      medianDaysToFirstMeeting(
        {
          ...data,
          people: data.people.map((s) => ({ ...s, firstMeetingAt: undefined })),
        },
        nov,
      ),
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
        appliesTo: ['person', 'organisation'],
        inheritInTree: true,
        order: 1,
      }),
    ).toEqual([
      { valueId: 'mkt_uk', total: 3 },
      { valueId: 'none', total: 1 },
    ]));
});

describe('topOrganisations', () => {
  it('ranks top-level organisations by the value won in the period, sub-units included', () =>
    expect(topOrganisations(data, nov, { depth: 0, metric: 'revenue', limit: 2, now })).toEqual([
      { organisationId: 'grp', value: 8000 },
    ]));
  it('ranks by organisation importance, skipping unrated', () =>
    expect(topOrganisations(data, nov, { depth: 0, metric: 'importance', limit: 5, now })).toEqual([
      { organisationId: 'riv', value: 4 },
    ]));
});

describe('mapPoints', () => {
  it('plots importance across and relationship up on 0–1 axes, omitting the unrated', () => {
    const points = mapPoints(data, now);
    expect(points.map((p) => p.personId)).toEqual(['p1', 'p3']);
    expect(points[0]).toMatchObject({ x: 0.8, y: 0.6 });
  });
});

describe('scopeInsightsData', () => {
  it('scopes data to an organisation subtree', () => {
    const scoped = scopeInsightsData(data, { scope: 'riv', subUnits: true });
    expect(scoped.people.map((s) => s.id)).toEqual(['p3', 'p4']);
    expect(scoped.projects.map((p) => p.id)).toEqual(['projB', 'o2']);
    expect(
      scopeInsightsRecords(data, { scope: 'riv', subUnits: true }).touchpoints.map((e) => e.id),
    ).toEqual(['e4', 'e5']);
  });
  it('leaves data untouched without filters', () =>
    expect(scopeInsightsData(data, { subUnits: true }).people).toHaveLength(4));
});

describe('scopeActions', () => {
  it('keeps actions in the scoped units or involving a kept person', () =>
    expect(
      scopeActions(data, { ownerIds: ['st_1'], subUnits: true }, data.actions).map((a) => a.id),
    ).toEqual(['x']));
  it('keeps every action without filters', () =>
    expect(scopeActions(data, { subUnits: true }, data.actions)).toHaveLength(2));
});

const marketField = {
  id: 'market',
  name: 'Market',
  kind: 'single' as const,
  appliesTo: ['person' as const, 'organisation' as const],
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
  it('summarises projects being pursued, their value and single-threading', () =>
    expect(pipelineSummary(data)).toEqual({
      openCount: 3,
      openValue: 50000,
      singleThreaded: 3,
    }));
});
