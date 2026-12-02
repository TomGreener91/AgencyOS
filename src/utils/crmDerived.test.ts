import { describe, expect, it } from 'vitest';
import {
  ancestorIdsFrom,
  derivePersonActivity,
  fieldAnswerIds,
  fieldValueKeysFor,
  fieldValueKeysFromIndex,
  isCompletedOnTime,
  meetingTypeIds,
  scopeContextFromIndex,
  scopeFieldsFor,
  unitValuesFromChain,
  type ScopeContext,
} from '@/utils/crmDerived';
import type { CustomFieldDefinition } from '@/types/config';
import { NO_VALUE } from '@/utils/customFields';
import { activityByField, type InsightsRecords } from '@/test/insightsReference';
import { buildOrgIndex } from '@/utils/orgTree';
import type { Organisation, Touchpoint, Person } from '@/types';

describe('scope fields', () => {
  const parents = new Map<string, string | undefined>([
    ['group', undefined],
    ['uk', 'group'],
    ['water', 'uk'],
    ['rail', 'uk'],
  ]);
  const people = new Map([['p1', { organisationId: 'rail' }]]);
  const ctx: ScopeContext = {
    personUnit: (id) => people.get(id)?.organisationId,
    ancestorIds: (id) => ancestorIdsFrom(parents, id),
  };

  it('combines the record unit and person units with all their ancestors', () => {
    expect(scopeFieldsFor({ organisationId: 'water', personIds: ['p1'] }, ctx)).toEqual({
      unitIds: ['rail', 'water'],
      scopeIds: ['group', 'rail', 'uk', 'water'],
    });
  });
  it('ignores a person whose unit is unknown', () => {
    expect(scopeFieldsFor({ organisationId: 'water', personIds: ['ghost'] }, ctx)).toEqual({
      unitIds: ['water'],
      scopeIds: ['group', 'uk', 'water'],
    });
  });
  it('keeps a organisationId missing from the tree', () => {
    expect(scopeFieldsFor({ organisationId: 'deleted' }, ctx)).toEqual({
      unitIds: ['deleted'],
      scopeIds: ['deleted'],
    });
  });
  it('returns empty arrays for a record with no links', () => {
    expect(scopeFieldsFor({ personIds: [] }, ctx)).toEqual({ unitIds: [], scopeIds: [] });
  });
  it('stops ancestor walks on a cycle', () => {
    expect(
      ancestorIdsFrom(
        new Map([
          ['a', 'b'],
          ['b', 'a'],
        ]),
        'a',
      ),
    ).toEqual(['b']);
  });
  it('builds the same context from an org index', () => {
    const unit = (id: string, parentId?: string) => ({ id, name: id, parentId }) as Organisation;
    const index = buildOrgIndex([
      unit('group'),
      unit('uk', 'group'),
      unit('water', 'uk'),
      unit('rail', 'uk'),
    ]);
    const fromIndex = scopeContextFromIndex(index, people);
    const record = { organisationId: 'water', personIds: ['p1'] };
    expect(scopeFieldsFor(record, fromIndex)).toEqual(scopeFieldsFor(record, ctx));
  });
  it('stops at a parent that is not in the tree, like the index does', () => {
    expect(ancestorIdsFrom(new Map([['a', 'gone']]), 'a')).toEqual([]);
    const unit = (id: string, parentId?: string) => ({ id, name: id, parentId }) as Organisation;
    const index = buildOrgIndex([unit('uk'), unit('orphan', 'gone'), unit('rail', 'uk')]);
    const parentMap = new Map(
      [...index.byId.values()].map(
        (organisation) => [organisation.id, organisation.parentId] as const,
      ),
    );
    const fromIndex = scopeContextFromIndex(index, new Map());
    for (const id of ['uk', 'orphan', 'rail']) {
      expect(ancestorIdsFrom(parentMap, id)).toEqual(fromIndex.ancestorIds(id));
    }
  });
});

describe('derivePersonActivity', () => {
  const touchpoints = [
    { date: '2026-03-01', typeId: 'call', personIds: ['p1'] },
    { date: '2026-01-05', typeId: 'call', personIds: ['p1'] },
    { date: '2026-02-10', typeId: 'meeting', personIds: ['p1'] },
  ];
  const actions = [
    { dueDate: '2026-04-01', personIds: ['p1'] },
    { dueDate: '2026-03-15', completedAt: '2026-03-10', personIds: ['p1'] },
  ];
  const isMeeting = (t?: string) => t === 'meeting';

  it('derives first, last, first meeting and next step', () => {
    expect(derivePersonActivity('p1', touchpoints, actions, isMeeting)).toEqual({
      lastTouchpointAt: '2026-03-01',
      firstTouchpointAt: '2026-01-05',
      firstMeetingAt: '2026-02-10',
      nextStepDueAt: '2026-04-01',
    });
  });

  it('returns an empty object for a person with nothing', () => {
    expect(derivePersonActivity('p9', touchpoints, actions, isMeeting)).toEqual({});
  });

  it('omits firstMeetingAt when no touchpoint is a meeting', () => {
    expect(
      derivePersonActivity(
        'p1',
        touchpoints.slice(0, 2).filter((x) => x.typeId === 'call'),
        [],
        isMeeting,
      ),
    ).toEqual({
      lastTouchpointAt: '2026-03-01',
      firstTouchpointAt: '2026-01-05',
    });
  });
});

describe('meetingTypeIds', () => {
  it('returns only types whose countsAsMeeting attribute is true', () => {
    const types = [
      { id: 'a', name: 'A', order: 0, attrs: { countsAsMeeting: true } },
      { id: 'b', name: 'B', order: 1, attrs: { countsAsMeeting: false } },
      { id: 'c', name: 'C', order: 2 },
    ];
    expect([...meetingTypeIds(types)]).toEqual(['a']);
  });
});

describe('isCompletedOnTime', () => {
  it('is true for early and same-day completion, false for late or open', () => {
    const due = { dueDate: '2026-11-05' };
    expect(isCompletedOnTime({ ...due, completedAt: '2026-11-04T10:00:00Z' })).toBe(true);
    expect(isCompletedOnTime({ ...due, completedAt: '2026-11-05T23:00:00Z' })).toBe(true);
    expect(isCompletedOnTime({ ...due, completedAt: '2026-11-06T01:00:00Z' })).toBe(false);
    expect(isCompletedOnTime(due)).toBe(false);
  });
});

describe('fieldValueKeysFor', () => {
  const def = (
    over: Partial<CustomFieldDefinition> & Pick<CustomFieldDefinition, 'id'>,
  ): CustomFieldDefinition => ({
    name: over.id,
    kind: 'multi',
    appliesTo: ['person', 'organisation'],
    order: 0,
    ...over,
  });
  const market = def({ id: 'market', inheritInTree: true });
  const skills = def({ id: 'skills', appliesTo: ['person'] });
  const budget = def({ id: 'budget', appliesTo: ['project'] });
  const units = [
    { id: 'group', name: 'Group', fields: { market: ['uk'] } },
    { id: 'water', name: 'Water', parentId: 'group' },
    { id: 'rail', name: 'Rail', parentId: 'group', fields: { market: ['ie'] } },
  ] as unknown as Organisation[];
  const index = buildOrgIndex(units);
  const people = new Map<string, Pick<Person, 'fields'>>([
    ['p1', { fields: { market: ['fr'], skills: ['a'] } }],
    ['p2', { fields: { market: ['de', 'fr'], skills: [] } }],
    ['p3', { fields: {} }],
  ]);
  const ctx = fieldValueKeysFromIndex(index, people, [market, skills, budget]);

  it("uses the people's answers first, unioned across people", () => {
    expect(fieldValueKeysFor({ organisationId: 'rail', personIds: ['p1', 'p2'] }, ctx)).toEqual([
      'market:de',
      'market:fr',
      'skills:a',
    ]);
  });
  it("falls back to the unit's answer, inherited down the tree", () => {
    expect(fieldValueKeysFor({ organisationId: 'water', personIds: ['p3'] }, ctx)).toEqual([
      'market:uk',
      'skills:',
    ]);
    expect(fieldValueKeysFor({ organisationId: 'rail' }, ctx)).toEqual(['market:ie', 'skills:']);
  });
  it('adds the none token for an unanswered field and skips project-only fields', () => {
    const bare = fieldValueKeysFromIndex(buildOrgIndex([]), new Map(), [market, budget]);
    expect(fieldValueKeysFor({ organisationId: 'gone' }, bare)).toEqual(['market:']);
  });
  it('gives the server the same unit fallback from a parent chain', () => {
    const chain = new Map(units.map((u) => [u.id, { parentId: u.parentId, fields: u.fields }]));
    const server = { people, unitValues: unitValuesFromChain(chain), fields: [market, skills] };
    for (const e of [
      { organisationId: 'water', personIds: ['p3'] },
      { organisationId: 'rail', personIds: ['p1'] },
      { organisationId: 'group' },
    ]) {
      expect(fieldValueKeysFor(e, server)).toEqual(fieldValueKeysFor(e, ctx));
    }
  });
  it("counting tokens per value equals activityByField's breakdown", () => {
    const records = [...people].map(([id, p]) => ({ id, ...p }) as unknown as Person);
    const touchpoints = [
      { id: 'e1', organisationId: 'rail', date: '2026-11-02', personIds: ['p1', 'p2'] },
      { id: 'e2', organisationId: 'water', date: '2026-11-03', personIds: ['p3'] },
      { id: 'e3', organisationId: 'rail', date: '2026-11-04' },
      { id: 'e4', organisationId: 'gone', date: '2026-11-05' },
    ] as unknown as Touchpoint[];
    const range = { start: new Date(2026, 10, 1), end: new Date(2026, 10, 30, 23, 59) };
    const data = { index, people: records, touchpoints } as unknown as InsightsRecords;
    for (const field of [market, skills]) {
      const counts = new Map<string, number>();
      for (const e of touchpoints) {
        for (const key of fieldValueKeysFor(e, ctx)) {
          const [fieldId, value] = key.split(':');
          if (fieldId !== field.id) continue;
          const valueId = value || NO_VALUE;
          counts.set(valueId, (counts.get(valueId) ?? 0) + 1);
        }
      }
      const expected = activityByField(data, range, field);
      expect(Object.fromEntries(counts)).toEqual(
        Object.fromEntries(expected.map((row) => [row.valueId, row.total])),
      );
    }
  });
});

describe('fieldAnswerIds', () => {
  it('lists answered and multi-valued fields, ignoring empty answers', () => {
    expect(fieldAnswerIds({ c: [], b: ['x', 'y'], a: ['x'] })).toEqual({
      answeredFieldIds: ['a', 'b'],
      multiValuedFieldIds: ['b'],
    });
    expect(fieldAnswerIds()).toEqual({ answeredFieldIds: [], multiValuedFieldIds: [] });
  });
});
