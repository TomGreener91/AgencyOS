import { describe, expect, it } from 'vitest';
import {
  ancestorIdsFrom,
  isDerivedOnlyChange,
  sameValue,
  scopeContextFromIndex,
  scopeFieldsFor,
  type ScopeContext,
} from '@/utils/crmDerived';
import { buildOrgIndex } from '@/utils/orgTree';
import type { Client } from '@/types';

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
