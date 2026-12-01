// A small CRM for the Insights parity tests, shared by the pure tests and the emulator tests. Its
// derived fields are stamped with the same pure helpers the triggers and the client use, so the
// callable's counts can be compared with today's browser functions over the same arrays.
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type {
  ActionItem,
  Client,
  ConfigItem,
  CustomFieldDefinition,
  Engagement,
  LevelHistoryEntry,
  Stakeholder,
} from '@/types';
import {
  fieldValueKeysFor,
  fieldValueKeysFromIndex,
  isCompletedOnTime,
  scopeContextFromIndex,
  scopeFieldsFor,
} from '@/utils/crmDerived';
import {
  activityByField,
  activityByStaff,
  activityByType,
  activityKpis,
  levelMovement,
  scopeInsightsRecords,
  type InsightsRecords,
} from '@/test/insightsReference';
import {
  fieldActivityFrom,
  insightsActivityInput,
  staffActivityFrom,
  stepCompletionFrom,
  typeActivityFrom,
  type InsightsScope,
} from '@/utils/insights';
import type { InsightsActivity, InsightsActivityInput } from '@/utils/insightsActivity';
import { levelDirection } from '@/utils/levels';
import { buildOrgIndex } from '@/utils/orgTree';

/** November 2026, the period every parity case reads. */
export const PARITY_RANGE = {
  start: new Date(2026, 10, 1),
  end: new Date(2026, 10, 30, 23, 59, 59, 999),
};
/** The staff members the fixture's touchpoints name. */
export const PARITY_STAFF = ['st_a', 'st_b'];

/** The one reportable field: answered by people and units, inherited down the tree. */
export const marketField: CustomFieldDefinition = {
  id: 'market',
  name: 'Market',
  kind: 'multi',
  appliesTo: ['stakeholder', 'organisation'],
  reportable: true,
  inheritInTree: true,
  order: 0,
};

const unit = (id: string, parentId?: string, market?: string[]): Client =>
  ({
    id,
    name: id,
    ...(parentId ? { parentId } : {}),
    ...(market ? { fields: { market } } : {}),
  }) as Client;

const person = (id: string, clientId: string, ownerId: string, extra: Partial<Stakeholder> = {}) =>
  ({
    id,
    fullName: id,
    clientId,
    ownerId,
    isMainContact: false,
    sectorIds: [],
    supportingOwnerIds: [],
    tagIds: [],
    connections: [],
    playbook: {},
    links: [],
    roleHistory: [],
    createdAt: '2026-01-01',
    createdBy: 'st_a',
    updatedAt: '2026-01-01',
    ...extra,
  }) as Stakeholder;

const units = [
  unit('group'),
  unit('uk', 'group', ['uk']),
  unit('water', 'uk'),
  unit('rail', 'uk'),
  unit('eu', 'group', ['fr']),
  unit('paris', 'eu'),
];
const people = [
  person('p1', 'rail', 'st_a', { fields: { market: ['uk'] } }),
  person('p2', 'water', 'st_b'),
  person('p3', 'paris', 'st_a', { fields: { market: ['fr'] } }),
  person('p4', 'water', 'st_b', { archived: true, fields: { market: ['de'] } }),
];
const types: ConfigItem[] = [
  { id: 'call', name: 'Call', order: 0 },
  { id: 'meeting', name: 'Meeting', order: 1 },
  { id: 'intro', name: 'Intro', order: 2, attrs: { countsAsIntroduction: true } },
];

const touchpoint = (
  id: string,
  date: string,
  clientId: string,
  stakeholderIds: string[],
  typeId: string | undefined,
  internalAttendeeIds: string[],
): Engagement => ({
  id,
  date,
  clientId,
  stakeholderIds,
  ...(typeId ? { typeId } : {}),
  internalAttendeeIds,
  externalAttendeeNames: [],
  subject: id,
  notes: '',
});

const rawTouchpoints = [
  touchpoint('t1', '2026-11-02', 'rail', ['p1'], 'call', ['st_a']),
  touchpoint('t2', '2026-11-05', 'water', ['p2'], 'meeting', ['st_a', 'st_b']),
  touchpoint('t3', '2026-11-10', 'paris', ['p3'], 'intro', ['st_b']),
  touchpoint('t4', '2026-11-12', 'water', [], undefined, ['st_a']),
  touchpoint('t5', '2026-11-15', 'paris', ['p1'], 'intro', ['st_a']),
  touchpoint('t6', '2026-10-20', 'rail', ['p1'], 'call', ['st_a']),
  touchpoint('t7', '2026-11-20', 'water', ['p4'], 'meeting', []),
  touchpoint('t8', '2026-11-30', 'paris', ['p3', 'p2'], 'call', ['st_b']),
];

const action = (
  id: string,
  dueDate: string,
  stakeholderIds: string[],
  clientId?: string,
  completedAt?: string,
): ActionItem => ({
  id,
  text: id,
  dueDate,
  ownerId: 'st_a',
  stakeholderIds,
  ...(clientId ? { clientId } : {}),
  ...(completedAt ? { completedAt } : {}),
  createdAt: '2026-10-01',
  createdBy: 'st_a',
});

const rawActions = [
  action('a1', '2026-11-10', ['p1'], 'rail', '2026-11-09T10:00:00.000Z'),
  action('a2', '2026-11-12', ['p2'], 'water', '2026-11-15T10:00:00.000Z'),
  action('a3', '2026-11-20', ['p3'], 'paris'),
  action('a4', '2026-11-22', ['p1'], undefined, '2026-11-22T12:00:00.000Z'),
  action('a5', '2026-12-05', ['p2'], 'water'),
];

const entry = (
  id: string,
  subjectId: string,
  changedAt: string,
  to: number,
  from?: number,
  extra: Partial<LevelHistoryEntry> = {},
): LevelHistoryEntry => ({
  id,
  subjectType: 'stakeholder',
  subjectId,
  level: 'relationship',
  ...(from === undefined ? {} : { from }),
  to,
  direction: levelDirection(from, to),
  changedAt,
  changedBy: 'st_a',
  ...extra,
});

const index = buildOrgIndex(units);
const peopleById = new Map(people.map((p) => [p.id, p]));
const scopeCtx = scopeContextFromIndex(index, peopleById);
const fieldCtx = fieldValueKeysFromIndex(index, peopleById, [marketField]);

/** The fixture's records, with derived and client-set fields stamped as on save. */
export const parityRecords = {
  units,
  people,
  types,
  touchpoints: rawTouchpoints.map((e) => ({
    ...e,
    ...scopeFieldsFor(e, scopeCtx),
    fieldValueKeys: fieldValueKeysFor(e, fieldCtx),
  })),
  actions: rawActions.map((a) => ({
    ...a,
    ...scopeFieldsFor(a, scopeCtx),
    open: !a.completedAt,
    completedOnTime: isCompletedOnTime(a),
  })),
  levelHistory: [
    entry('h1', 'p1', '2026-11-03T10:00:00.000Z', 3, 2),
    entry('h2', 'p2', '2026-11-06T10:00:00.000Z', 1, 3),
    entry('h3', 'p3', '2026-11-07T10:00:00.000Z', 2),
    entry('h4', 'p3', '2026-11-08T10:00:00.000Z', 4, 2),
    entry('h5', 'p1', '2026-11-09T10:00:00.000Z', 2, 1, { level: 'importance' }),
    entry('h6', 'uk', '2026-11-10T10:00:00.000Z', 2, 1, { subjectType: 'organisation' }),
    entry('h7', 'p2', '2026-10-01T10:00:00.000Z', 2, 1),
  ],
};

/** The fixture as the Insights page holds it today. */
export const parityData: InsightsRecords = {
  index,
  stakeholders: people,
  projects: [],
  engagements: parityRecords.touchpoints,
  actions: parityRecords.actions,
  levelHistory: parityRecords.levelHistory,
  touchpointTypes: new Map(types.map((t) => [t.id, t])),
  settings: DEFAULT_CRM_SETTINGS,
};

/** The three parity cases: no filter, a unit scope, and a people filter. */
export const parityCases: Array<{ name: string; scope: InsightsScope }> = [
  { name: 'no filter', scope: { subUnits: true } },
  { name: 'a unit scope', scope: { scope: 'uk', subUnits: true } },
  { name: 'a people filter', scope: { ownerIds: ['st_a'], subUnits: true } },
];

/** The crmInsights request the browser sends for a case. */
export const parityInput = (scope: InsightsScope): InsightsActivityInput =>
  insightsActivityInput(parityData, scope, PARITY_RANGE, {
    today: '2026-11-30',
    staffIds: PARITY_STAFF,
    fields: [{ id: marketField.id, values: ['uk', 'fr', 'de'] }],
  });

/** Today's browser figures for a case, in the shapes the widgets show. */
export const browserFigures = (scope: InsightsScope) => {
  const data = scopeInsightsRecords(parityData, scope);
  const kpis = activityKpis(data, PARITY_RANGE);
  return {
    introductions: kpis.introductions,
    nextStepCompletion: kpis.nextStepCompletion,
    movement: levelMovement(data, PARITY_RANGE),
    byStaff: activityByStaff(data, PARITY_RANGE),
    byType: activityByType(data, PARITY_RANGE),
    byField: activityByField(data, PARITY_RANGE, marketField),
  };
};

/** The callable's figures in the same shapes, for comparison with browserFigures. */
export const callableFigures = (activity: InsightsActivity) => ({
  introductions: activity.introductions,
  nextStepCompletion: stepCompletionFrom(activity),
  movement: activity.levels,
  byStaff: staffActivityFrom(activity),
  byType: typeActivityFrom(activity),
  byField: fieldActivityFrom(activity, marketField.id),
});
