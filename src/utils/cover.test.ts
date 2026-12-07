import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { Organisation, CustomFieldDefinition, Person } from '@/types';
import { organisationCover, peopleCover } from '@/utils/cover';
import { buildOrgIndex } from '@/utils/orgTree';

const now = new Date(2026, 10, 28, 12);
const settings = { ...DEFAULT_CRM_SETTINGS, inactiveAfterDays: 60 };

const market: CustomFieldDefinition = {
  id: 'market',
  name: 'Market',
  kind: 'single',
  appliesTo: ['person', 'organisation'],
  inheritInTree: true,
  order: 1,
};

const unit = (id: string, extra: Partial<Organisation> = {}): Organisation => ({
  id,
  name: id,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: ['st_1'],
  tagIds: [],
  ...extra,
});

const units = [
  unit('grp', { relationship: 'external', fields: { market: ['m1'] } }),
  unit('uk', { parentId: 'grp', ownerIds: ['st_2'] }),
  unit('quiet', { relationship: 'external' }),
  unit('nobody', { ownerIds: [] }),
  unit('old', { archived: true }),
  unit('us', { relationship: 'internal' }),
];
const index = buildOrgIndex(units);
const lastTouched = new Map<string, { lastTouchedAt?: string }>([
  ['grp', { lastTouchedAt: '2026-11-20' }],
  ['uk', { lastTouchedAt: '2026-08-01' }],
  ['quiet', {}],
  ['us', { lastTouchedAt: '2026-11-27' }],
]);

describe('organisationCover', () => {
  const rows = organisationCover(index, lastTouched, {}, settings, now, { fieldDefs: [market] });
  it('lists every owned, active unit, never-touched then longest since contact first', () =>
    expect(rows.map((r) => r.unit.id)).toEqual(['quiet', 'uk', 'grp', 'us']));
  it('flags units past the contact window', () =>
    expect(rows.filter((r) => r.overdue).map((r) => r.unit.id)).toEqual(['quiet', 'uk']));
  it('honours scope, relationship, owner and custom field filters', () => {
    const ids = (scope: Parameters<typeof organisationCover>[2]) =>
      organisationCover(index, lastTouched, scope, settings, now, { fieldDefs: [market] }).map(
        (r) => r.unit.id,
      );
    expect(ids({ scope: 'grp', subUnits: true })).toEqual(['uk', 'grp']);
    expect(ids({ relationship: 'internal' })).toEqual(['us']);
    expect(ids({ ownerIds: ['st_2'] })).toEqual(['uk']);
    expect(ids({ fields: { market: ['m1'] } })).toEqual(['uk', 'grp']);
  });
  it('can show only overdue units', () =>
    expect(
      organisationCover(index, lastTouched, {}, settings, now, { overdueOnly: true }).map(
        (r) => r.unit.id,
      ),
    ).toEqual(['quiet', 'uk']));
  it('can list the active units nobody owns instead', () =>
    expect(
      organisationCover(index, lastTouched, {}, settings, now, { unowned: true }).map(
        (r) => r.unit.id,
      ),
    ).toEqual(['nobody']));
});

describe('peopleCover', () => {
  const person = (id: string, extra: Partial<Person>): Person =>
    ({ id, fullName: id, ownerId: 'st_1', ...extra }) as Person;
  const people = [
    person('recent', { lastTouchpointAt: '2026-11-25' }),
    person('lapsed', { lastTouchpointAt: '2026-07-01' }),
    person('never', {}),
    person('unowned', { ownerId: undefined }),
    person('gone', { archived: true }),
  ];
  it('lists owned, active people longest since contact first', () =>
    expect(peopleCover(people, settings, now).map((p) => p.id)).toEqual([
      'never',
      'lapsed',
      'recent',
    ]));
  it('can show only people past their contact window', () =>
    expect(peopleCover(people, settings, now, { overdueOnly: true }).map((p) => p.id)).toEqual([
      'never',
      'lapsed',
    ]));
  it('can list the active people nobody owns instead', () =>
    expect(peopleCover(people, settings, now, { unowned: true }).map((p) => p.id)).toEqual([
      'unowned',
    ]));
});
