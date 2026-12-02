// The Insights activity figures counted in SQL must equal the browser's own `activityFromRecords`
// over the same records. The oracle gets the records as the old callable read them: narrowed to the
// people when a people filter is set, else to the scope (`scopeFieldsFor`), with each touchpoint's
// answer keys worked out by `fieldValueKeysFor` (people first, else the unit's answer, inherited
// from the nearest ancestor when the field says so).
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ActionItem, CustomFieldDefinition, Touchpoint } from '@/types';
import {
  ancestorIdsFrom,
  fieldValueKeysFor,
  isAnswerKeyField,
  scopeFieldsFor,
  unitValuesFromChain,
  type ScopeContext,
} from '@/utils/crmDerived';
import { activityFromRecords, type InsightsActivityInput } from '@/utils/insightsActivity';
import type { Db } from '../../src/db/client';
import { insightsActivity } from '../../src/db/queries/insights';
import { loadActions, loadTouchpoints } from '../../src/db/records/activity';
import { loadOrganisations, loadPeople } from '../../src/db/records/crm';
import { loadConfigList, loadCustomFields } from '../../src/db/records/settings';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

const QUARTER = { from: '2026-10-01', to: '2026-12-31' };
const TODAY = '2026-11-15';

// Edge rows on top of the seed:
// - tp_in_last: the range's last day, no people, at a unit two levels below the market answer.
// - tp_in_first: the range's first day, at a unit with no market answer, with one person who has
//   none and one (pp_in_1) whose answer differs from the unit's inherited one.
// - tp_in_before: the day before the range.
// - tp_in_loop: at a unit in a parent loop.
const EXTRA_TOUCHPOINTS = [
  { id: 'tp_in_last', date: '2026-12-31', organisationId: 'cl_acme_uk_wfin' },
  { id: 'tp_in_first', date: '2026-10-01', organisationId: 'cl_acme_uk_water' },
  { id: 'tp_in_before', date: '2026-09-30', organisationId: 'cl_acme_uk' },
  { id: 'tp_in_loop', date: '2026-11-02', organisationId: 'cl_loop_a' },
].map((e) => ({ ...e, subject: `Insights ${e.id}`, notes: '', createdBy: 'st_10' }));

// Steps completed late on the due day in UTC (on time, though already the next day in British
// Summer Time) and just after midnight UTC the day after (late), one with no organisation, and one
// due just after the range.
const EXTRA_ACTIONS = [
  {
    id: 'act_in_on_time',
    dueDate: '2026-12-31',
    completedAt: '2026-12-31T23:30:00.000Z',
    organisationId: 'cl_acme_uk_water',
  },
  {
    id: 'act_in_on_time_bst',
    dueDate: '2026-10-20',
    completedAt: '2026-10-20T23:30:00.000Z',
    organisationId: 'cl_acme_uk',
  },
  { id: 'act_in_late', dueDate: '2026-10-01', completedAt: '2026-10-02T00:10:00.000Z' },
  { id: 'act_in_after', dueDate: '2027-01-01', organisationId: 'cl_acme_uk' },
].map((a) => ({ ...a, text: a.id, ownerId: 'st_10', createdBy: 'st_10' }));

let db: Db;
let close: () => Promise<void>;
let touchpoints: Touchpoint[];
let actions: ActionItem[];
let base: InsightsActivityInput;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
  await db.insert(t.person).values({
    id: 'pp_in_1',
    fullName: 'Insights Person',
    organisationId: 'cl_acme_uk',
  });
  await db.insert(t.personFieldAnswer).values({ recordId: 'pp_in_1', optionId: 'mkt_eu' });
  // A field only projects answer: touchpoints carry no answer keys for it.
  await db
    .insert(t.customField)
    .values({ id: 'proj_only', name: 'Project only', kind: 'single', appliesTo: ['project'] });
  await db.insert(t.customFieldOption).values({ id: 'po_1', fieldId: 'proj_only', name: 'One' });
  // Two units that are each other's parent: the walk up must stop, and A inherits B's answer.
  await db.insert(t.organisation).values([
    { id: 'cl_loop_a', name: 'Loop A' },
    { id: 'cl_loop_b', name: 'Loop B', parentId: 'cl_loop_a' },
  ]);
  await db
    .update(t.organisation)
    .set({ parentId: 'cl_loop_b' })
    .where(eq(t.organisation.id, 'cl_loop_a'));
  await db.insert(t.organisationFieldAnswer).values({ recordId: 'cl_loop_b', optionId: 'mkt_eu' });
  await db.insert(t.touchpoint).values(EXTRA_TOUCHPOINTS);
  await db.insert(t.touchpointPerson).values([
    { touchpointId: 'tp_in_first', personId: 'pp_acme_3' },
    { touchpointId: 'tp_in_first', personId: 'pp_in_1' },
  ]);
  await db.insert(t.touchpointStaff).values({ touchpointId: 'tp_in_last', staffId: 'st_10' });
  await db.insert(t.action).values(EXTRA_ACTIONS);
  await db.insert(t.actionPerson).values({ actionId: 'act_in_late', personId: 'pp_riv_1' });

  const [loadedTouchpoints, loadedActions, people, organisations, fields, types] =
    await Promise.all([
      loadTouchpoints(db),
      loadActions(db),
      loadPeople(db),
      loadOrganisations(db),
      loadCustomFields(db),
      loadConfigList(db, 'touchpointTypes'),
    ]);
  const personUnit = new Map(people.map((p) => [p.id, p.organisationId]));
  const parents = new Map(organisations.map((o) => [o.id, o.parentId]));
  const scope: ScopeContext = {
    personUnit: (id) => personUnit.get(id),
    ancestorIds: (unit) => ancestorIdsFrom(parents, unit),
  };
  const answers = {
    people: new Map(people.map((p) => [p.id, p])),
    unitValues: unitValuesFromChain(
      new Map(organisations.map((o) => [o.id, { parentId: o.parentId, fields: o.fields }])),
    ),
    fields,
  };
  touchpoints = loadedTouchpoints.map((e) => ({
    ...e,
    ...scopeFieldsFor(e, scope),
    fieldValueKeys: fieldValueKeysFor(e, answers),
  }));
  actions = loadedActions.map((a) => ({ ...a, ...scopeFieldsFor(a, scope) }));

  const answerFields = fields.filter(isAnswerKeyField);
  // Every type but the last is listed, so the last one's touchpoints count as untyped.
  base = {
    range: QUARTER,
    today: TODAY,
    typeIds: types.slice(0, -1).map((type) => type.id),
    introductionTypeIds: types
      .filter((type) => type.attrs?.countsAsIntroduction === true)
      .map((type) => type.id),
    staffIds: [...new Set(loadedTouchpoints.flatMap((e) => e.internalAttendeeIds))].sort(),
    fields: answerFields.map((f: CustomFieldDefinition) => ({
      id: f.id,
      values: (f.options ?? []).map((o) => o.id),
    })),
  };
}, 60_000);
afterAll(() => close());

/** The figures from the records the old callable read for the input, as the browser computes them. */
const oracle = (input: InsightsActivityInput) => {
  if (input.personIds) {
    const people = new Set(input.personIds);
    const involves = (r: { personIds?: string[] }) =>
      (r.personIds ?? []).some((p) => people.has(p));
    return activityFromRecords(touchpoints.filter(involves), actions.filter(involves), input);
  }
  const { scope } = input;
  if (!scope) return activityFromRecords(touchpoints, actions, input);
  const inScope = (r: { scopeIds?: string[]; unitIds?: string[] }) =>
    ((scope.includeSubUnits ? r.scopeIds : r.unitIds) ?? []).includes(scope.unitId);
  return activityFromRecords(touchpoints.filter(inScope), actions.filter(inScope), input);
};

type Case = [string, (input: InsightsActivityInput) => InsightsActivityInput];

const INSIGHTS_CASES: Case[] = [
  ['no filters', (i) => i],
  [
    'a unit scope with sub-units',
    (i) => ({ ...i, scope: { unitId: 'cl_acme', includeSubUnits: true } }),
  ],
  [
    'a unit scope without sub-units',
    (i) => ({ ...i, scope: { unitId: 'cl_acme_uk', includeSubUnits: false } }),
  ],
  [
    'a unit scope in a parent loop',
    (i) => ({ ...i, scope: { unitId: 'cl_loop_b', includeSubUnits: true } }),
  ],
  [
    'a people filter',
    (i) => ({ ...i, personIds: ['pp_acme_1', 'pp_acme_3', 'pp_riv_1', 'pp_ng_1', 'pp_in_1'] }),
  ],
  ['a people filter matching no one', (i) => ({ ...i, personIds: [] })],
  ['a staff filter', (i) => ({ ...i, staffIds: ['st_10', 'st_2', 'st_missing'] })],
  [
    'a period with no touchpoints',
    (i) => ({ ...i, range: { from: '2030-01-01', to: '2030-03-31' } }),
  ],
  ['a whole year', (i) => ({ ...i, range: { from: '2026-01-01', to: '2026-12-31' } })],
  [
    'a field answered by the organisation when the person has none',
    (i) => ({ ...i, fields: i.fields.filter((f) => f.id === 'market') }),
  ],
  [
    "some of a field's values, a field only projects answer, and one that does not exist",
    (i) => ({
      ...i,
      fields: [
        { id: 'market', values: ['mkt_uk'] },
        { id: 'proj_only', values: ['po_1'] },
        { id: 'nope', values: ['x'] },
      ],
    }),
  ],
];

describe('insightsActivity', () => {
  it.each(INSIGHTS_CASES)('matches activityFromRecords for %s', async (_name, build) => {
    const input = build(base);

    expect(await insightsActivity(db, input)).toEqual(oracle(input));
  });

  it('exercises every rule the cases are meant to cover', () => {
    const all = oracle(base);
    const market = all.byField.market ?? {};

    expect(all.touchpoints).toBeGreaterThan(5);
    expect(all.untyped).toBeGreaterThan(0);
    expect(all.introductions).toBeGreaterThan(0);
    expect(Object.keys(all.byStaff).length).toBeGreaterThan(1);
    expect(all.steps.due).toBeGreaterThan(all.steps.onTime);
    expect(all.steps.onTime).toBeGreaterThan(0);
    expect(Object.keys(market).length).toBeGreaterThan(2);
    // tp_in_last inherits mkt_uk from two levels up; tp_in_first takes pp_in_1's mkt_eu.
    const keysOf = (id: string) => touchpoints.find((e) => e.id === id)?.fieldValueKeys;
    expect(keysOf('tp_in_last')).toContain('market:mkt_uk');
    expect(keysOf('tp_in_first')).toContain('market:mkt_eu');
    expect(keysOf('tp_in_first')).not.toContain('market:mkt_uk');
    expect(keysOf('tp_in_loop')).toContain('market:mkt_eu');
    expect(
      oracle({ ...base, scope: { unitId: 'cl_acme', includeSubUnits: true } }).touchpoints,
    ).toBeGreaterThan(0);
    expect(
      oracle({ ...base, scope: { unitId: 'cl_acme_uk', includeSubUnits: false } }).touchpoints,
    ).toBeGreaterThan(0);
  });
});
