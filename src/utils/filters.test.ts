import { describe, expect, it } from 'vitest';
import {
  countActiveFilters,
  parseFilters,
  serializeFilters,
  type FilterSchema,
} from '@/utils/filters';

type F = { q: string; tagIds: string[]; subUnits: boolean };
const schema: FilterSchema<F> = { q: 'string', tagIds: 'string[]', subUnits: 'boolean' };
const defaults = { subUnits: true };

describe('URL filters', () => {
  it('round-trips', () => {
    const f = { q: 'flood', tagIds: ['a', 'b'], subUnits: false };
    expect(parseFilters(serializeFilters(f, schema, defaults), schema, defaults)).toEqual(f);
  });
  it('serialises arrays and booleans compactly', () =>
    expect(
      serializeFilters({ q: 'x', tagIds: ['a', 'b'], subUnits: false }, schema, defaults),
    ).toEqual({
      q: 'x',
      tagIds: 'a,b',
      subUnits: '0',
    }));
  it('omits empty values and defaults', () =>
    expect(serializeFilters({ q: '', tagIds: [], subUnits: true }, schema, defaults)).toEqual({}));
  it('applies defaults when absent', () =>
    expect(parseFilters({}, schema, defaults)).toEqual({ subUnits: true }));
  it('takes the first of repeated keys', () =>
    expect(parseFilters({ q: ['a', 'b'] }, schema).q).toBe('a'));
  it('ignores unknown keys and empty array entries', () =>
    expect(parseFilters({ other: 'x', tagIds: 'a,,b' }, schema)).toEqual({ tagIds: ['a', 'b'] }));
  it('parses booleans from 1 and 0', () => {
    expect(parseFilters({ subUnits: '1' }, schema).subUnits).toBe(true);
    expect(parseFilters({ subUnits: '0' }, schema, defaults).subUnits).toBe(false);
  });
  it('counts only non-default filters', () =>
    expect(countActiveFilters({ q: 'x', subUnits: true }, schema, defaults)).toBe(1));
});
