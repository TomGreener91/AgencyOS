import { describe, expect, it } from 'vitest';
import { approvedQuote, proj } from '@/test/crmFixtures';
import type { Person } from '@/types';
import { isSingleThreaded, projectOutcome, projectRevenue } from '@/utils/pipeline';

const people = new Map<string, Person>(
  [
    { id: 'p1', archived: false },
    { id: 'p2', archived: false },
    { id: 'gone', archived: true },
  ].map((p) => [p.id, p as Person]),
);

describe('projectOutcome', () => {
  it('treats pre-sale statuses as open', () => {
    for (const status of ['Lead', 'Quoting', 'With Client'] as const)
      expect(projectOutcome(proj({ status }))).toBe('open');
  });
  it('treats active work and completed projects as won', () => {
    expect(projectOutcome(proj({ status: 'Active' }))).toBe('won');
    expect(projectOutcome(proj({ status: 'Closed', closureType: 'Won' }))).toBe('won');
    expect(projectOutcome(proj({ status: 'Closed' }))).toBe('won');
  });
  it('treats lost and cancelled projects as lost', () => {
    expect(projectOutcome(proj({ status: 'Closed', closureType: 'Lost' }))).toBe('lost');
    expect(projectOutcome(proj({ status: 'Closed', closureType: 'Cancelled' }))).toBe('lost');
  });
});

describe('isSingleThreaded', () => {
  it('flags open projects with one person', () =>
    expect(isSingleThreaded(proj(), people)).toBe(true));
  it('flags open projects with nobody', () =>
    expect(isSingleThreaded(proj({ personIds: [] }), people)).toBe(true));
  it('ignores won projects', () =>
    expect(isSingleThreaded(proj({ status: 'Active', personIds: [] }), people)).toBe(false));
  it('does not count archived people', () =>
    expect(isSingleThreaded(proj({ personIds: ['p1', 'gone'] }), people)).toBe(true));
  it('clears with two active people', () =>
    expect(isSingleThreaded(proj({ personIds: ['p1', 'p2'] }), people)).toBe(false));
});

describe('projectRevenue', () => {
  it('sums the approved quotes on the project', () =>
    expect(
      projectRevenue(proj({ id: 'a' }), [approvedQuote('a', 1000), approvedQuote('b', 500)]),
    ).toBe(1000));
});
