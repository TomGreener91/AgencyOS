import { describe, expect, it } from 'vitest';
import { CONFIG_LISTS } from '@/config/configLists';
import type { ConfigItem } from '@/types/config';
import {
  activeItems,
  findDuplicateByName,
  nextOrder,
  readAttr,
  resolveConfigLabel,
  sortConfigItems,
} from '@/utils/configItems';

const a: ConfigItem = { id: 'a', name: 'Beta', order: 2 };
const b: ConfigItem = { id: 'b', name: 'Alpha', order: 2 };
const c: ConfigItem = { id: 'c', name: 'Zed', order: 1, archived: true };

describe('sortConfigItems', () => {
  it('sorts by order then name when ordered', () =>
    expect(sortConfigItems([a, b, c], true).map((i) => i.id)).toEqual(['c', 'b', 'a']));
  it('sorts by name when unordered', () =>
    expect(sortConfigItems([a, b, c], false).map((i) => i.id)).toEqual(['b', 'a', 'c']));
  it('does not mutate its input', () => {
    const input = [a, b, c];
    sortConfigItems(input, true);
    expect(input.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('activeItems', () => {
  it('hides archived items', () => expect(activeItems([a, c]).map((i) => i.id)).toEqual(['a']));
  it('keeps the current value even when archived', () =>
    expect(activeItems([a, c], 'c').map((i) => i.id)).toEqual(['a', 'c']));
});

describe('findDuplicateByName', () => {
  it('finds duplicates ignoring case and spaces', () =>
    expect(findDuplicateByName([a], '  beta ')?.id).toBe('a'));
  it('ignores the item being edited', () =>
    expect(findDuplicateByName([a], 'Beta', 'a')).toBeUndefined());
  it('collapses inner whitespace', () =>
    expect(findDuplicateByName([{ ...a, name: 'Key  Organisation' }], 'key organisation')?.id).toBe(
      'a',
    ));
});

describe('resolveConfigLabel', () => {
  const lookup = new Map([[c.id, c]]);
  it('labels archived references', () =>
    expect(resolveConfigLabel(lookup, 'c')).toEqual({
      label: 'Zed (archived)',
      archived: true,
      missing: false,
    }));
  it('labels unknown references', () =>
    expect(resolveConfigLabel(lookup, 'x')).toEqual({
      label: 'Unknown',
      archived: false,
      missing: true,
    }));
  it('labels empty references', () =>
    expect(resolveConfigLabel(lookup, undefined)).toEqual({
      label: '—',
      archived: false,
      missing: true,
    }));
});

describe('nextOrder', () => {
  it('appends order after the max', () => expect(nextOrder([a, c])).toBe(3));
  it('starts at 1 for an empty list', () => expect(nextOrder([])).toBe(1));
});

describe('readAttr', () => {
  const def = CONFIG_LISTS.tags;
  it('falls back to the declared default', () =>
    expect(readAttr<string>({ id: 't', name: 'T', order: 1 }, def, 'alertLevel')).toBe('none'));
  it('reads a stored value', () =>
    expect(
      readAttr<string>(
        { id: 't', name: 'T', order: 1, attrs: { alertLevel: 'danger' } },
        def,
        'alertLevel',
      ),
    ).toBe('danger'));
});
