import { describe, expect, it } from 'vitest';
import { CONFIG_LIST_KEYS, CONFIG_LISTS, getConfigListDefinition } from '@/config/configLists';
import { getIcon, ICONS } from '@/constants/icons';

describe('config list registry', () => {
  it('defines every key exactly once', () => {
    expect(CONFIG_LIST_KEYS).toHaveLength(6);
    expect(new Set(CONFIG_LIST_KEYS).size).toBe(6);
    for (const key of CONFIG_LIST_KEYS) expect(CONFIG_LISTS[key].key).toBe(key);
  });

  it('parents tags to tag groups', () =>
    expect(CONFIG_LISTS.tags.parent).toEqual({
      list: 'tagGroups',
      label: 'Group',
      required: true,
    }));

  it('declares tag group selection and applicability attrs with defaults', () => {
    const attrs = CONFIG_LISTS.tagGroups.attrs;
    expect(attrs.find((a) => a.key === 'selection')?.default).toBe('multi');
    expect(attrs.find((a) => a.key === 'appliesTo')?.default).toEqual([
      'stakeholder',
      'organisation',
      'project',
      'touchpoint',
    ]);
  });

  it('declares touchpoint type counters', () =>
    expect(CONFIG_LISTS.touchpointTypes.attrs.map((a) => a.key)).toEqual([
      'countsAsIntroduction',
      'countsAsMeeting',
    ]));

  it('looks up system definitions by key', () =>
    expect(getConfigListDefinition('tags').label).toBe('Tags'));

  it('builds a definition for a custom field’s values', () => {
    const def = getConfigListDefinition('cf_market', [
      {
        id: 'market',
        name: 'Market',
        kind: 'single',
        appliesTo: ['stakeholder', 'organisation'],
        order: 1,
      },
    ]);
    expect(def).toMatchObject({ key: 'cf_market', label: 'Market', area: 'Custom' });
    expect(def.description).toBe('Pick one · applies to people, organisations');
  });

  it('limits tag names to 20 characters and fixes the level lists', () => {
    expect(CONFIG_LISTS.tags.nameMaxLength).toBe(20);
    expect(CONFIG_LISTS.relationshipLevels.fixed).toBe(true);
    expect(CONFIG_LISTS.importanceLevels.fixed).toBe(true);
  });
});

describe('icon registry', () => {
  it('falls back to the tag icon for unknown keys', () => expect(getIcon('nope')).toBe(ICONS.tag));
  it('falls back when no key is given', () => expect(getIcon(undefined)).toBe(ICONS.tag));
  it('resolves known keys', () => expect(getIcon('star')).toBe(ICONS.star));
});
