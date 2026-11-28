import { describe, expect, it } from 'vitest';
import type { Client, CustomFieldDefinition } from '@/types';
import {
  breakdownByField,
  customFieldListKey,
  fieldUsage,
  fieldsFor,
  matchesFieldFilters,
  missingRequiredFields,
  parseFieldFilters,
  resolveFieldValues,
  serializeFieldFilters,
} from '@/utils/customFields';
import { buildOrgIndex } from '@/utils/orgTree';

const field = (id: string, extra: Partial<CustomFieldDefinition> = {}): CustomFieldDefinition => ({
  id,
  name: id,
  kind: 'single',
  appliesTo: ['stakeholder', 'organisation'],
  order: 1,
  ...extra,
});

const unit = (id: string, extra: Partial<Client> = {}): Client => ({
  id,
  name: id,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  ...extra,
});

describe('customFieldListKey', () => {
  it('stores a field’s values under cf_<id>', () =>
    expect(customFieldListKey('market')).toBe('cf_market'));
});

describe('fieldsFor', () => {
  const defs = [
    field('b', { order: 2 }),
    field('a', { order: 1 }),
    field('proj', { appliesTo: ['project'] }),
    field('old', { archived: true }),
  ];
  it('lists active fields for a record type in order', () =>
    expect(fieldsFor('stakeholder', defs).map((f) => f.id)).toEqual(['a', 'b']));
  it('can include archived fields', () =>
    expect(fieldsFor('stakeholder', defs, { includeArchived: true }).map((f) => f.id)).toContain(
      'old',
    ));
});

describe('resolveFieldValues', () => {
  const index = buildOrgIndex([
    unit('grp', { fields: { market: ['uk'] } }),
    unit('div', { parentId: 'grp' }),
    unit('team', { parentId: 'div', fields: { market: ['ie'] } }),
  ]);
  it('uses a unit’s own answer first', () =>
    expect(resolveFieldValues('team', field('market', { inheritInTree: true }), index)).toEqual({
      values: ['ie'],
    }));
  it('inherits from the nearest ancestor when the field allows it', () =>
    expect(resolveFieldValues('div', field('market', { inheritInTree: true }), index)).toEqual({
      values: ['uk'],
      inheritedFromId: 'grp',
    }));
  it('does not inherit otherwise', () =>
    expect(resolveFieldValues('div', field('market'), index)).toEqual({ values: [] }));
});

describe('matchesFieldFilters', () => {
  const values = (id: string): string[] => ({ market: ['uk'], skills: ['a', 'b'] })[id] ?? [];
  it('matches when every filtered field shares a value (OR within, AND across)', () => {
    expect(matchesFieldFilters(values, { market: ['uk', 'ie'], skills: ['b'] })).toBe(true);
    expect(matchesFieldFilters(values, { market: ['ie'] })).toBe(false);
  });
  it('matches records with no answer through the "none" value', () =>
    expect(matchesFieldFilters(values, { other: ['none'] })).toBe(true));
  it('ignores empty filters', () => expect(matchesFieldFilters(values, { market: [] })).toBe(true));
});

describe('field filters in the URL', () => {
  it('round-trips through one query value', () => {
    const filters = { market: ['uk', 'ie'], skills: ['a'] };
    const raw = serializeFieldFilters(filters);
    expect(raw).toBe('market:uk|ie;skills:a');
    expect(parseFieldFilters(raw)).toEqual(filters);
  });
  it('drops empty fields and returns undefined when nothing is set', () => {
    expect(serializeFieldFilters({ market: [] })).toBeUndefined();
    expect(parseFieldFilters(undefined)).toEqual({});
    expect(parseFieldFilters('market:')).toEqual({});
  });
});

describe('missingRequiredFields', () => {
  it('names required fields without an answer', () =>
    expect(
      missingRequiredFields('stakeholder', [field('a', { required: true }), field('b')], {}),
    ).toEqual(['a']));
  it('accepts answered required fields', () =>
    expect(
      missingRequiredFields('stakeholder', [field('a', { required: true })], { a: ['x'] }),
    ).toEqual([]));
});

describe('breakdownByField', () => {
  it('totals a measure per value, counting records without an answer as none', () =>
    expect(
      breakdownByField([
        { values: ['uk'], weight: 2 },
        { values: ['uk', 'ie'], weight: 1 },
        { values: [], weight: 5 },
      ]),
    ).toEqual([
      { valueId: 'none', total: 5 },
      { valueId: 'uk', total: 3 },
      { valueId: 'ie', total: 1 },
    ]));
});

describe('fieldUsage', () => {
  it('counts records holding an answer, and those holding several', () =>
    expect(
      fieldUsage('skills', [
        { fields: { skills: ['a'] } },
        { fields: { skills: ['a', 'b'] } },
        { fields: { other: ['x'] } },
        {},
      ]),
    ).toEqual({ records: 2, multiValued: 1 }));
});
