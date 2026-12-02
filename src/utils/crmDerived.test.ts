import { describe, expect, it } from 'vitest';
import {
  actionEffects,
  ancestorIdsFrom,
  changedFields,
  derivePersonActivity,
  fieldAnswerIds,
  fieldDefinitionChanged,
  fieldsChanged,
  fieldValueKeysFor,
  fieldValueKeysFromIndex,
  influenceInputsChanged,
  isCompletedOnTime,
  meetingFlagChanged,
  movedParent,
  movedUnit,
  needsSyncStamp,
  REMOVE,
  syncAtMillis,
  touchpointEffects,
  isDerivedOnlyChange,
  meetingTypeIds,
  sameValue,
  scopeContextFromIndex,
  scopeFieldsFor,
  unitValuesFromChain,
  type ScopeContext,
} from '@/utils/crmDerived';
import type { ConfigItem, CustomFieldDefinition } from '@/types/config';
import { NO_VALUE } from '@/utils/customFields';
import { activityByField, type InsightsRecords } from '@/test/insightsReference';
import { buildOrgIndex } from '@/utils/orgTree';
import type { ActionItem, Organisation, Touchpoint, Project, Person } from '@/types';

describe('syncAtMillis', () => {
  it('converts timestamp-like values', () => expect(syncAtMillis({ toMillis: () => 42 })).toBe(42));
  it('keeps numbers', () => expect(syncAtMillis(7)).toBe(7));
  it('ignores anything else', () => expect(syncAtMillis('x')).toBeUndefined());
});

describe('sameValue', () => {
  it('compares arrays and objects deeply, ignoring key order', () => {
    expect(sameValue({ a: [1, { b: 2 }], c: 1 }, { c: 1, a: [1, { b: 2 }] })).toBe(true);
    expect(sameValue(['a', 'b'], ['b', 'a'])).toBe(false);
  });
  it('uses isEqual when a value has one', () => {
    const ts = (n: number) => ({ n, isEqual: (o: { n: number }) => o.n === n });
    expect(sameValue(ts(1), ts(1))).toBe(true);
    expect(sameValue(ts(1), ts(2))).toBe(false);
  });
});

describe('sameValue edge cases', () => {
  it('distinguishes null from undefined', () => expect(sameValue(null, undefined)).toBe(false));
  it('distinguishes an array from an object with the same index keys', () => {
    expect(sameValue(['a'], { 0: 'a' })).toBe(false);
    expect(sameValue({ 0: 'a' }, ['a'])).toBe(false);
  });
  it('compares dates by time', () => {
    expect(sameValue(new Date(1), new Date(1))).toBe(true);
    expect(sameValue(new Date(1), new Date(2))).toBe(false);
  });
  it('does not treat different Maps as equal', () => {
    expect(sameValue(new Map([[1, 2]]), new Map([[3, 4]]))).toBe(false);
    expect(sameValue(new Map(), new Map())).toBe(false);
  });
  it('uses isEqual on values nested inside objects', () => {
    const ts = (n: number) => ({ n, isEqual: (o: { n: number }) => o.n === n });
    expect(sameValue({ a: [ts(1)] }, { a: [ts(1)] })).toBe(true);
    expect(sameValue({ a: [ts(1)] }, { a: [ts(2)] })).toBe(false);
  });
});

describe('isDerivedOnlyChange', () => {
  it('applies ownership per collection', () => {
    const before = { id: 'x' };
    const after = { id: 'x', lastTouchpointAt: '2026-11-01' };
    expect(isDerivedOnlyChange('organisations', before, after)).toBe(true);
    expect(isDerivedOnlyChange('touchpoints', before, after)).toBe(false);
  });
  const person = { id: 'p1', fullName: 'Ann', organisationId: 'uk' };
  it('is true when only trigger-owned or stamp fields changed', () =>
    expect(
      isDerivedOnlyChange('people', person, {
        ...person,
        lastTouchpointAt: '2026-11-01',
        syncAt: 5,
      }),
    ).toBe(true));
  it('is false when a user field changed', () =>
    expect(isDerivedOnlyChange('people', person, { ...person, fullName: 'Bea' })).toBe(false));
  it('is false for creates and deletes', () => {
    expect(isDerivedOnlyChange('people', undefined, person)).toBe(false);
    expect(isDerivedOnlyChange('people', person, undefined)).toBe(false);
  });
  it('is true for a write that changed nothing', () =>
    expect(isDerivedOnlyChange('touchpoints', person, { ...person })).toBe(true));
});

describe('changedFields', () => {
  it('keeps only changed keys and marks keys that became undefined for removal', () => {
    expect(changedFields({ a: 1, b: 2 }, { a: 1, b: undefined, c: 3 })).toEqual({
      b: REMOVE,
      c: 3,
    });
  });
  it('ignores keys missing from next, and undefined keys that were already absent', () => {
    expect(changedFields({ a: 1, keep: 'x' }, { a: 1, gone: undefined })).toEqual({});
  });
  it('compares values deeply', () => {
    expect(changedFields({ ids: ['a', 'b'] }, { ids: ['a', 'b'] })).toEqual({});
    expect(changedFields({ ids: ['a', 'b'] }, { ids: ['b', 'a'] })).toEqual({ ids: ['b', 'a'] });
  });
});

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

const touchpoint = (over: Partial<Touchpoint> = {}): Touchpoint => ({
  id: 't1',
  organisationId: 'water',
  date: '2026-11-01',
  subject: 'Intro',
  notes: 'private notes',
  internalAttendeeIds: ['s1'],
  externalAttendeeNames: [],
  ...over,
});

const action = (over: Partial<ActionItem> = {}): ActionItem => ({
  id: 'a1',
  text: 'Call back',
  dueDate: '2026-11-05T09:00:00Z',
  ownerId: 'u1',
  personIds: ['p1'],
  createdAt: '2026-11-01',
  createdBy: 'u1',
  ...over,
});

describe('touchpointEffects', () => {
  it('unions people and units across before and after, sorted and de-duplicated', () => {
    const before = touchpoint({ personIds: ['p2', 'p1'], unitIds: ['water'] });
    const after = touchpoint({ personIds: ['p1', 'p3'], date: '2026-11-03' });
    expect(touchpointEffects(before, after, ['rail', 'water'])).toEqual({
      personIds: ['p1', 'p2', 'p3'],
      unitIds: ['rail', 'water'],
      subjectChanged: false,
    });
  });
  it('falls back to the organisationId for an unstamped before and treats missing afterUnitIds as empty', () => {
    expect(touchpointEffects(touchpoint(), touchpoint()).unitIds).toEqual(['water']);
    expect(touchpointEffects(undefined, touchpoint()).unitIds).toEqual([]);
  });
  it('drops empty ids', () => {
    expect(
      touchpointEffects(touchpoint({ organisationId: '' }), undefined, ['', 'a']).unitIds,
    ).toEqual(['a']);
  });
  it('flags a subject change only when both sides exist', () => {
    expect(touchpointEffects(touchpoint(), touchpoint({ subject: 'New' })).subjectChanged).toBe(
      true,
    );
    expect(touchpointEffects(undefined, touchpoint()).subjectChanged).toBe(false);
    expect(touchpointEffects(touchpoint(), undefined).subjectChanged).toBe(false);
  });
});

describe('actionEffects', () => {
  it('unions people and touchpoints', () => {
    const before = action({ personIds: ['p2'], touchpointId: 't1' });
    const after = action({ personIds: ['p1'], touchpointId: 't2', dueDate: '2026-11-09' });
    expect(actionEffects(before, after)).toEqual({
      personIds: ['p1', 'p2'],
      touchpointIds: ['t1', 't2'],
    });
  });
  it('ignores a missing touchpoint link', () => {
    expect(actionEffects(undefined, action()).touchpointIds).toEqual([]);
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

describe('answer key change detectors', () => {
  it('fieldsChanged ignores creates and empty answers, and catches edits and deletes', () => {
    expect(fieldsChanged(undefined, { fields: { a: ['x'] } })).toBe(false);
    expect(fieldsChanged({ fields: { a: ['x'] } }, { fields: { a: ['x'], b: [] } })).toBe(false);
    expect(fieldsChanged({ fields: { a: ['x'] } }, { fields: { a: ['y'] } })).toBe(true);
    expect(fieldsChanged({ fields: { a: ['x'] } }, undefined)).toBe(true);
    expect(fieldsChanged({}, undefined)).toBe(false);
  });
  it('fieldDefinitionChanged fires on add, remove, scope and inheritance changes only', () => {
    const field = {
      id: 'm',
      name: 'Market',
      kind: 'single',
      appliesTo: ['organisation'],
      order: 0,
    } as CustomFieldDefinition;
    expect(fieldDefinitionChanged(undefined, field)).toBe(true);
    expect(fieldDefinitionChanged(field, undefined)).toBe(true);
    expect(fieldDefinitionChanged(field, { ...field, inheritInTree: true })).toBe(true);
    expect(fieldDefinitionChanged(field, { ...field, appliesTo: ['project'] })).toBe(true);
    expect(fieldDefinitionChanged(field, { ...field, name: 'Region', archived: true })).toBe(false);
    const projectOnly = { ...field, appliesTo: ['project'] } as CustomFieldDefinition;
    expect(fieldDefinitionChanged(undefined, projectOnly)).toBe(false);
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

describe('change detectors', () => {
  it('movedUnit is true only for an update that changes organisationId', () => {
    expect(movedUnit({ organisationId: 'a' }, { organisationId: 'b' })).toBe(true);
    expect(movedUnit({ organisationId: 'a' }, { organisationId: 'a' })).toBe(false);
    expect(movedUnit(undefined, { organisationId: 'a' })).toBe(false);
    expect(movedUnit({ organisationId: 'a' }, undefined)).toBe(false);
  });
  it('movedParent treats a missing parent and undefined as equal', () => {
    const unit = (parentId?: string) => ({ id: 'u', name: 'u', parentId }) as Organisation;
    expect(movedParent(unit(), unit(undefined))).toBe(false);
    expect(movedParent(unit('a'), unit('b'))).toBe(true);
    expect(movedParent(unit(), unit('b'))).toBe(true);
    expect(movedParent(undefined, unit('b'))).toBe(false);
  });
  it('influenceInputsChanged reacts to creates, involvedAt and person sets', () => {
    const project = (over: Partial<Project> = {}) => ({ id: 'p', ...over }) as Project;
    expect(influenceInputsChanged(undefined, project())).toBe(true);
    expect(influenceInputsChanged(project(), undefined)).toBe(false);
    expect(influenceInputsChanged(project({ involvedAt: 'a' }), project({ involvedAt: 'b' }))).toBe(
      true,
    );
    expect(
      influenceInputsChanged(
        project({ personIds: ['a', 'b'] }),
        project({ personIds: ['b', 'a'] }),
      ),
    ).toBe(false);
    expect(influenceInputsChanged(project(), project({ personIds: ['a'] }))).toBe(true);
    expect(influenceInputsChanged(project(), project({ personIds: [] }))).toBe(false);
  });
  it('meetingFlagChanged compares the countsAsMeeting flag', () => {
    const type = (countsAsMeeting?: boolean) =>
      ({ id: 't', name: 'T', order: 0, attrs: { countsAsMeeting } }) as ConfigItem;
    expect(meetingFlagChanged(type(false), type(true))).toBe(true);
    expect(meetingFlagChanged(type(undefined), type(false))).toBe(false);
    expect(meetingFlagChanged(undefined, type(true))).toBe(true);
    expect(meetingFlagChanged(undefined, type(false))).toBe(false);
    expect(meetingFlagChanged(type(true), undefined)).toBe(true);
    expect(meetingFlagChanged(type(false), undefined)).toBe(false);
  });
  it('needsSyncStamp stamps creates and real edits but not stamped or derived-only writes', () => {
    expect(needsSyncStamp('organisations', undefined, { id: 'a', name: 'A' })).toBe(true);
    expect(needsSyncStamp('organisations', undefined, undefined)).toBe(false);
    expect(
      needsSyncStamp('organisations', { name: 'A', syncAt: 1 }, { name: 'B', syncAt: 2 }),
    ).toBe(false);
    expect(needsSyncStamp('organisations', { name: 'A' }, { name: 'B' })).toBe(true);
    expect(
      needsSyncStamp(
        'people',
        { name: 'A', lastTouchpointAt: 'x' },
        { name: 'A', lastTouchpointAt: 'y' },
      ),
    ).toBe(false);
  });
  it('needsSyncStamp repairs a write that removes syncAt', () => {
    const stamp = { toMillis: () => 1_000 };
    expect(needsSyncStamp('organisations', { name: 'A', syncAt: stamp }, { name: 'B' })).toBe(true);
  });
  it('needsSyncStamp repairs a write that turns syncAt into a map', () => {
    const stamp = { toMillis: () => 1_000 };
    const mangled = { seconds: 1, nanoseconds: 0 };
    expect(
      needsSyncStamp('projects', { name: 'A', syncAt: stamp }, { name: 'B', syncAt: mangled }),
    ).toBe(true);
  });
});
