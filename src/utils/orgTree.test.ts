import { describe, expect, it } from 'vitest';
import type { Organisation } from '@/types';
import {
  ancestorsOf,
  buildOrgIndex,
  buildOrgOptions,
  descendantIdsOf,
  filterTreeIds,
  findDuplicateSibling,
  lowestCommonAncestor,
  pathOf,
  resolveInherited,
  resolveRelationship,
  rootOf,
  wouldCreateCycle,
} from '@/utils/orgTree';

const unit = (id: string, overrides: Partial<Organisation> = {}): Organisation => ({
  id,
  name: id,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  ...overrides,
});

const fixture: Organisation[] = [
  unit('grp', { name: 'Acme Group', relationship: 'internal', sectorId: 's1' }),
  unit('uk', { name: 'Acme UK', parentId: 'grp' }),
  unit('water', { name: 'Water', parentId: 'uk' }),
  unit('flood', { name: 'Flood Resilience', parentId: 'water' }),
  unit('fin1', { name: 'Finance', parentId: 'uk' }),
  unit('riv', { name: 'Riverside Authority', relationship: 'external' }),
  unit('fin2', { name: 'Finance', parentId: 'riv' }),
  unit('orph', { name: 'Orphan', parentId: 'missing' }),
  unit('arch', { name: 'Archived Dept', parentId: 'uk', archived: true }),
];

const idx = buildOrgIndex(fixture);

describe('paths and ancestry', () => {
  it('builds paths root-first', () =>
    expect(pathOf('flood', idx)).toBe('Acme Group › Acme UK › Water › Flood Resilience'));
  it('treats orphans as roots', () => {
    expect(ancestorsOf('orph', idx)).toEqual([]);
    expect(idx.children.get(null)?.map((c) => c.id)).toContain('orph');
  });
  it('finds the root', () => expect(rootOf('flood', idx)?.id).toBe('grp'));
  it('terminates on corrupt cycles', () => {
    const bad = buildOrgIndex([unit('x', { parentId: 'y' }), unit('y', { parentId: 'x' })]);
    expect(ancestorsOf('x', bad).length).toBeLessThanOrEqual(1);
    expect(pathOf('x', bad)).toContain('x');
  });
  it('handles a 7-level chain', () => {
    const chain = Array.from({ length: 7 }, (_, i) =>
      unit(`n${i}`, { parentId: i ? `n${i - 1}` : undefined }),
    );
    const ci = buildOrgIndex(chain);
    expect(ancestorsOf('n6', ci)).toHaveLength(6);
    expect(wouldCreateCycle('n0', 'n6', ci)).toBe(true);
  });
});

describe('descendants and inheritance', () => {
  it('collects descendants including self, excluding archived', () =>
    expect([...descendantIdsOf('uk', idx)].sort()).toEqual(['fin1', 'flood', 'uk', 'water']));
  it('includes archived descendants on request', () =>
    expect(descendantIdsOf('uk', idx, { includeArchived: true }).has('arch')).toBe(true));
  it('inherits relationship from the root', () => {
    expect(resolveRelationship('flood', idx)).toBe('internal');
    expect(resolveRelationship('fin2', idx)).toBe('external');
    expect(resolveRelationship('orph', idx)).toBe('external');
  });
  it('inherits fields from the nearest ancestor', () =>
    expect(resolveInherited('flood', 'sectorId', idx)).toEqual({
      value: 's1',
      inheritedFromId: 'grp',
    }));
  it('reports own values without an inheritance source', () =>
    expect(resolveInherited('grp', 'sectorId', idx)).toEqual({ value: 's1' }));
  it('returns nothing when no ancestor sets the field', () =>
    expect(resolveInherited('fin2', 'regionId', idx)).toEqual({}));
});

describe('moves', () => {
  it('refuses moving a unit under itself or its descendant', () => {
    expect(wouldCreateCycle('uk', 'flood', idx)).toBe(true);
    expect(wouldCreateCycle('uk', 'uk', idx)).toBe(true);
  });
  it('allows moving elsewhere or to the top level', () => {
    expect(wouldCreateCycle('flood', 'riv', idx)).toBe(false);
    expect(wouldCreateCycle('flood', undefined, idx)).toBe(false);
  });
});

describe('lowestCommonAncestor', () => {
  it('finds the deepest shared unit', () =>
    expect(lowestCommonAncestor(['flood', 'fin1'], idx)).toBe('uk'));
  it('returns the unit itself for one id', () =>
    expect(lowestCommonAncestor(['flood'], idx)).toBe('flood'));
  it('returns the ancestor when one id contains the other', () =>
    expect(lowestCommonAncestor(['water', 'flood'], idx)).toBe('water'));
  it('returns undefined across trees or for no ids', () => {
    expect(lowestCommonAncestor(['flood', 'fin2'], idx)).toBeUndefined();
    expect(lowestCommonAncestor([], idx)).toBeUndefined();
  });
});

describe('search and options', () => {
  it('keeps ancestors of search matches', () =>
    expect([...filterTreeIds('flood', idx)].sort()).toEqual(['flood', 'grp', 'uk', 'water']));
  it('returns every id for an empty query', () =>
    expect(filterTreeIds('  ', idx).size).toBe(fixture.length));
  it('disambiguates duplicate names by path', () => {
    const opts = buildOrgOptions(idx).filter((o) => o.label === 'Finance');
    expect(opts.map((o) => o.subLabel)).toEqual(['Acme Group › Acme UK', 'Riverside Authority']);
  });
  it('leaves roots without a sub-label', () =>
    expect(buildOrgOptions(idx).find((o) => o.id === 'grp')?.subLabel).toBeUndefined());
  it('excludes a subtree for move targets', () =>
    expect(buildOrgOptions(idx, { excludeSubtreeOf: 'uk' }).map((o) => o.id)).not.toContain(
      'water',
    ));
  it('filters by relationship', () =>
    expect(buildOrgOptions(idx, { relationship: 'external' }).map((o) => o.id)).toEqual([
      'orph',
      'riv',
      'fin2',
    ]));
  it('hides archived units and their subtrees unless kept', () => {
    const withChild = buildOrgIndex([...fixture, unit('archChild', { parentId: 'arch' })]);
    const ids = buildOrgOptions(withChild).map((o) => o.id);
    expect(ids).not.toContain('arch');
    expect(ids).not.toContain('archChild');
    expect(buildOrgOptions(withChild, { keepId: 'archChild' }).map((o) => o.id)).toContain(
      'archChild',
    );
  });
  it('flags duplicate siblings only', () => {
    expect(findDuplicateSibling('finance ', 'uk', idx)?.id).toBe('fin1');
    expect(findDuplicateSibling('Finance', 'water', idx)).toBeUndefined();
    expect(findDuplicateSibling('Finance', 'uk', idx, 'fin1')).toBeUndefined();
  });
});
