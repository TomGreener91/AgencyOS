import { describe, expect, it } from 'vitest';
import {
  actionDigestRow,
  actionEffects,
  ancestorIdsFrom,
  changedFields,
  dayKeyOf,
  derivePersonActivity,
  digestDocId,
  digestMove,
  fieldAnswerIds,
  influenceInputsChanged,
  levelHistoryDigestRow,
  meetingFlagChanged,
  movedParent,
  movedUnit,
  needsSyncStamp,
  REMOVE,
  touchpointDigestRow,
  touchpointEffects,
  isDerivedOnlyChange,
  meetingTypeIds,
  sameValue,
  scopeContextFromIndex,
  scopeFieldsFor,
  type ScopeContext,
} from '@/utils/crmDerived';
import type { ConfigItem } from '@/types/config';
import { buildOrgIndex } from '@/utils/orgTree';
import type { ActionItem, Client, Engagement, LevelHistoryEntry, Project } from '@/types';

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
    expect(isDerivedOnlyChange('clients', before, after)).toBe(true);
    expect(isDerivedOnlyChange('engagements', before, after)).toBe(false);
  });
  const person = { id: 'p1', fullName: 'Ann', clientId: 'uk' };
  it('is true when only trigger-owned or stamp fields changed', () =>
    expect(
      isDerivedOnlyChange('stakeholders', person, {
        ...person,
        lastTouchpointAt: '2026-11-01',
        syncAt: 5,
      }),
    ).toBe(true));
  it('is false when a user field changed', () =>
    expect(isDerivedOnlyChange('stakeholders', person, { ...person, fullName: 'Bea' })).toBe(
      false,
    ));
  it('is false for creates and deletes', () => {
    expect(isDerivedOnlyChange('stakeholders', undefined, person)).toBe(false);
    expect(isDerivedOnlyChange('stakeholders', person, undefined)).toBe(false);
  });
  it('is true for a write that changed nothing', () =>
    expect(isDerivedOnlyChange('engagements', person, { ...person })).toBe(true));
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
  const people = new Map([['p1', { clientId: 'rail' }]]);
  const ctx: ScopeContext = {
    personUnit: (id) => people.get(id)?.clientId,
    ancestorIds: (id) => ancestorIdsFrom(parents, id),
  };

  it('combines the record unit and person units with all their ancestors', () => {
    expect(scopeFieldsFor({ clientId: 'water', stakeholderIds: ['p1'] }, ctx)).toEqual({
      unitIds: ['rail', 'water'],
      scopeIds: ['group', 'rail', 'uk', 'water'],
    });
  });
  it('ignores a person whose unit is unknown', () => {
    expect(scopeFieldsFor({ clientId: 'water', stakeholderIds: ['ghost'] }, ctx)).toEqual({
      unitIds: ['water'],
      scopeIds: ['group', 'uk', 'water'],
    });
  });
  it('keeps a clientId missing from the tree', () => {
    expect(scopeFieldsFor({ clientId: 'deleted' }, ctx)).toEqual({
      unitIds: ['deleted'],
      scopeIds: ['deleted'],
    });
  });
  it('returns empty arrays for a record with no links', () => {
    expect(scopeFieldsFor({ stakeholderIds: [] }, ctx)).toEqual({ unitIds: [], scopeIds: [] });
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
    const unit = (id: string, parentId?: string) => ({ id, name: id, parentId }) as Client;
    const index = buildOrgIndex([
      unit('group'),
      unit('uk', 'group'),
      unit('water', 'uk'),
      unit('rail', 'uk'),
    ]);
    const fromIndex = scopeContextFromIndex(index, people);
    const record = { clientId: 'water', stakeholderIds: ['p1'] };
    expect(scopeFieldsFor(record, fromIndex)).toEqual(scopeFieldsFor(record, ctx));
  });
  it('stops at a parent that is not in the tree, like the index does', () => {
    expect(ancestorIdsFrom(new Map([['a', 'gone']]), 'a')).toEqual([]);
    const unit = (id: string, parentId?: string) => ({ id, name: id, parentId }) as Client;
    const index = buildOrgIndex([unit('uk'), unit('orphan', 'gone'), unit('rail', 'uk')]);
    const parentMap = new Map(
      [...index.byId.values()].map((client) => [client.id, client.parentId] as const),
    );
    const fromIndex = scopeContextFromIndex(index, new Map());
    for (const id of ['uk', 'orphan', 'rail']) {
      expect(ancestorIdsFrom(parentMap, id)).toEqual(fromIndex.ancestorIds(id));
    }
  });
});

describe('derivePersonActivity', () => {
  const touchpoints = [
    { date: '2026-03-01', typeId: 'call', stakeholderIds: ['p1'] },
    { date: '2026-01-05', typeId: 'call', stakeholderIds: ['p1'] },
    { date: '2026-02-10', typeId: 'meeting', stakeholderIds: ['p1'] },
  ];
  const actions = [
    { dueDate: '2026-04-01', stakeholderIds: ['p1'] },
    { dueDate: '2026-03-15', completedAt: '2026-03-10', stakeholderIds: ['p1'] },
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

const touchpoint = (over: Partial<Engagement> = {}): Engagement => ({
  id: 't1',
  clientId: 'water',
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
  stakeholderIds: ['p1'],
  createdAt: '2026-11-01',
  createdBy: 'u1',
  ...over,
});

describe('dayKeyOf and digestDocId', () => {
  it('takes the first 10 characters and names digest documents', () => {
    expect(dayKeyOf('2026-11-03T10:00:00Z')).toBe('2026-11-03');
    expect(digestDocId('actions', '2026-11-03')).toBe('actions_2026-11-03');
  });
});

describe('digestMove', () => {
  it('moves a row between days on a date edit', () => {
    expect(digestMove('2026-11-01', '2026-11-03')).toEqual({
      upsertDay: '2026-11-03',
      removeDay: '2026-11-01',
    });
  });
  it('only upserts on a create or an unchanged day', () => {
    expect(digestMove(undefined, '2026-11-03')).toEqual({ upsertDay: '2026-11-03' });
    expect(digestMove('2026-11-03', '2026-11-03')).toEqual({ upsertDay: '2026-11-03' });
  });
  it('only removes on a delete', () => {
    expect(digestMove('2026-11-01', undefined)).toEqual({ removeDay: '2026-11-01' });
  });
});

describe('touchpointEffects', () => {
  it('unions people and units across before and after, sorted and de-duplicated', () => {
    const before = touchpoint({ stakeholderIds: ['p2', 'p1'], unitIds: ['water'] });
    const after = touchpoint({ stakeholderIds: ['p1', 'p3'], date: '2026-11-03' });
    expect(touchpointEffects(before, after, ['rail', 'water'])).toEqual({
      personIds: ['p1', 'p2', 'p3'],
      unitIds: ['rail', 'water'],
      subjectChanged: false,
      digest: { upsertDay: '2026-11-03', removeDay: '2026-11-01' },
    });
  });
  it('falls back to the clientId for an unstamped before and treats missing afterUnitIds as empty', () => {
    expect(touchpointEffects(touchpoint(), touchpoint()).unitIds).toEqual(['water']);
    expect(touchpointEffects(undefined, touchpoint()).unitIds).toEqual([]);
  });
  it('drops empty ids', () => {
    expect(touchpointEffects(touchpoint({ clientId: '' }), undefined, ['', 'a']).unitIds).toEqual([
      'a',
    ]);
  });
  it('flags a subject change only when both sides exist', () => {
    expect(touchpointEffects(touchpoint(), touchpoint({ subject: 'New' })).subjectChanged).toBe(
      true,
    );
    expect(touchpointEffects(undefined, touchpoint()).subjectChanged).toBe(false);
    expect(touchpointEffects(touchpoint(), undefined).subjectChanged).toBe(false);
  });
  it('removes the day on a delete', () => {
    expect(touchpointEffects(touchpoint(), undefined).digest).toEqual({ removeDay: '2026-11-01' });
  });
  it('gives no upsert day when the after side has no date', () => {
    const digest = touchpointEffects(touchpoint(), touchpoint({ date: undefined })).digest;
    expect(digest.upsertDay).toBeUndefined();
    expect(digest).toEqual({ removeDay: '2026-11-01' });
  });
  it('gives no remove day when the before side has no date', () => {
    const digest = touchpointEffects(touchpoint({ date: undefined }), touchpoint()).digest;
    expect(digest.removeDay).toBeUndefined();
    expect(digest).toEqual({ upsertDay: '2026-11-01' });
  });
});

describe('actionEffects', () => {
  it('unions people and touchpoints and moves the due day', () => {
    const before = action({ stakeholderIds: ['p2'], touchpointId: 't1' });
    const after = action({ stakeholderIds: ['p1'], touchpointId: 't2', dueDate: '2026-11-09' });
    expect(actionEffects(before, after)).toEqual({
      personIds: ['p1', 'p2'],
      touchpointIds: ['t1', 't2'],
      digest: { upsertDay: '2026-11-09', removeDay: '2026-11-05' },
    });
  });
  it('ignores a missing touchpoint link', () => {
    expect(actionEffects(undefined, action()).touchpointIds).toEqual([]);
  });
  it('gives no upsert day when the after side has no due date', () => {
    const digest = actionEffects(action(), action({ dueDate: undefined })).digest;
    expect(digest.upsertDay).toBeUndefined();
    expect(digest).toEqual({ removeDay: '2026-11-05' });
  });
  it('gives no remove day when the before side has no due date', () => {
    const digest = actionEffects(action({ dueDate: undefined }), action()).digest;
    expect(digest.removeDay).toBeUndefined();
    expect(digest).toEqual({ upsertDay: '2026-11-05' });
  });
});

describe('digest rows', () => {
  it('omits absent fields and private text from a touchpoint row', () => {
    const row = touchpointDigestRow(touchpoint({ stakeholderIds: ['p1'] }));
    expect(row).toEqual({
      id: 't1',
      date: '2026-11-01',
      clientId: 'water',
      stakeholderIds: ['p1'],
      internalAttendeeIds: ['s1'],
    });
    expect('typeId' in row).toBe(false);
    expect('subject' in row).toBe(false);
    expect('notes' in row).toBe(false);
  });
  it('omits undefined values from an action row', () => {
    const row = actionDigestRow(action());
    expect(Object.values(row).every((v) => v !== undefined)).toBe(true);
    expect('completedAt' in row).toBe(false);
    expect('clientId' in row).toBe(false);
    expect(actionDigestRow(action({ completedAt: '2026-11-02', clientId: 'c' }))).toMatchObject({
      completedAt: '2026-11-02',
      clientId: 'c',
    });
  });
  it('keeps the whole level history entry without undefined values', () => {
    const entry: LevelHistoryEntry = {
      id: 'h1',
      subjectType: 'stakeholder',
      subjectId: 'p1',
      level: 'relationship',
      from: undefined,
      to: 3,
      changedAt: '2026-11-01',
      changedBy: 'u1',
    };
    const row = levelHistoryDigestRow(entry);
    expect('from' in row).toBe(false);
    expect(row).toMatchObject({ id: 'h1', to: 3, changedBy: 'u1' });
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
  it('movedUnit is true only for an update that changes clientId', () => {
    expect(movedUnit({ clientId: 'a' }, { clientId: 'b' })).toBe(true);
    expect(movedUnit({ clientId: 'a' }, { clientId: 'a' })).toBe(false);
    expect(movedUnit(undefined, { clientId: 'a' })).toBe(false);
    expect(movedUnit({ clientId: 'a' }, undefined)).toBe(false);
  });
  it('movedParent treats a missing parent and undefined as equal', () => {
    const unit = (parentId?: string) => ({ id: 'u', name: 'u', parentId }) as Client;
    expect(movedParent(unit(), unit(undefined))).toBe(false);
    expect(movedParent(unit('a'), unit('b'))).toBe(true);
    expect(movedParent(unit(), unit('b'))).toBe(true);
    expect(movedParent(undefined, unit('b'))).toBe(false);
  });
  it('influenceInputsChanged reacts to creates, involvedAt and stakeholder sets', () => {
    const project = (over: Partial<Project> = {}) => ({ id: 'p', ...over }) as Project;
    expect(influenceInputsChanged(undefined, project())).toBe(true);
    expect(influenceInputsChanged(project(), undefined)).toBe(false);
    expect(influenceInputsChanged(project({ involvedAt: 'a' }), project({ involvedAt: 'b' }))).toBe(
      true,
    );
    expect(
      influenceInputsChanged(
        project({ stakeholderIds: ['a', 'b'] }),
        project({ stakeholderIds: ['b', 'a'] }),
      ),
    ).toBe(false);
    expect(influenceInputsChanged(project(), project({ stakeholderIds: ['a'] }))).toBe(true);
    expect(influenceInputsChanged(project(), project({ stakeholderIds: [] }))).toBe(false);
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
    expect(needsSyncStamp('clients', undefined, { id: 'a', name: 'A' })).toBe(true);
    expect(needsSyncStamp('clients', undefined, undefined)).toBe(false);
    expect(needsSyncStamp('clients', { name: 'A', syncAt: 1 }, { name: 'B', syncAt: 2 })).toBe(
      false,
    );
    expect(needsSyncStamp('clients', { name: 'A' }, { name: 'B' })).toBe(true);
    expect(
      needsSyncStamp(
        'stakeholders',
        { name: 'A', lastTouchpointAt: 'x' },
        { name: 'A', lastTouchpointAt: 'y' },
      ),
    ).toBe(false);
  });
  it('needsSyncStamp repairs a write that removes syncAt', () => {
    const stamp = { toMillis: () => 1_000 };
    expect(needsSyncStamp('clients', { name: 'A', syncAt: stamp }, { name: 'B' })).toBe(true);
  });
  it('needsSyncStamp repairs a write that turns syncAt into a map', () => {
    const stamp = { toMillis: () => 1_000 };
    const mangled = { seconds: 1, nanoseconds: 0 };
    expect(
      needsSyncStamp('projects', { name: 'A', syncAt: stamp }, { name: 'B', syncAt: mangled }),
    ).toBe(true);
  });
});
