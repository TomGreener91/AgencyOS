import { describe, expect, it } from 'vitest';
import { CONFIG_LIST_KEYS, CONFIG_LISTS, getConfigListDefinition } from '@/config/configLists';
import { getIcon, ICONS } from '@/constants/icons';

describe('config list registry', () => {
  it('defines every key exactly once', () => {
    expect(CONFIG_LIST_KEYS).toHaveLength(10);
    expect(new Set(CONFIG_LIST_KEYS).size).toBe(10);
    for (const key of CONFIG_LIST_KEYS) expect(CONFIG_LISTS[key].key).toBe(key);
  });

  it('parents tags to tag groups', () =>
    expect(CONFIG_LISTS.tags.parent).toEqual({
      list: 'tagGroups',
      label: 'Group',
      required: true,
    }));

  it('maps opportunity stages to fixed categories', () =>
    expect(CONFIG_LISTS.opportunityStages.categories?.map((c) => c.value)).toEqual([
      'open',
      'won',
      'lost',
    ]));

  it('declares tag group selection and applicability attrs with defaults', () => {
    const attrs = CONFIG_LISTS.tagGroups.attrs;
    expect(attrs.find((a) => a.key === 'selection')?.default).toBe('multi');
    expect(attrs.find((a) => a.key === 'appliesTo')?.default).toEqual([
      'stakeholder',
      'organisation',
      'opportunity',
      'touchpoint',
    ]);
  });

  it('declares touchpoint type counters', () =>
    expect(CONFIG_LISTS.touchpointTypes.attrs.map((a) => a.key)).toEqual([
      'countsAsIntroduction',
      'countsAsMeeting',
    ]));

  it('looks up definitions by key', () =>
    expect(getConfigListDefinition('markets').label).toBe('Markets'));
});

describe('icon registry', () => {
  it('falls back to the tag icon for unknown keys', () => expect(getIcon('nope')).toBe(ICONS.tag));
  it('falls back when no key is given', () => expect(getIcon(undefined)).toBe(ICONS.tag));
  it('resolves known keys', () => expect(getIcon('star')).toBe(ICONS.star));
});
