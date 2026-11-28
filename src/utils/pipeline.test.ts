import { describe, expect, it } from 'vitest';
import { approvedQuote, proj } from '@/test/crmFixtures';
import type { Engagement, Stakeholder } from '@/types';
import { isInfluenced, isSingleThreaded, projectOutcome, projectRevenue } from '@/utils/pipeline';

const tp = (date: string, stakeholderIds: string[]): Engagement => ({
  id: `t-${date}`,
  clientId: 'c',
  date,
  subject: '',
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds,
});

const people = new Map<string, Stakeholder>(
  [
    { id: 'p1', archived: false },
    { id: 'p2', archived: false },
    { id: 'gone', archived: true },
  ].map((p) => [p.id, p as Stakeholder]),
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

describe('isInfluenced', () => {
  it('counts a touchpoint on the involvement date', () =>
    expect(isInfluenced(proj({ involvedAt: '2026-06-01' }), [tp('2026-06-01', ['p1'])])).toBe(
      true,
    ));
  it('ignores touchpoints after involvement', () =>
    expect(isInfluenced(proj({ involvedAt: '2026-06-01' }), [tp('2026-06-02', ['p1'])])).toBe(
      false,
    ));
  it('ignores touchpoints with other people', () =>
    expect(isInfluenced(proj({ involvedAt: '2026-06-01' }), [tp('2026-05-01', ['p2'])])).toBe(
      false,
    ));
  it('needs an involvement date', () =>
    expect(isInfluenced(proj(), [tp('2026-01-01', ['p1'])])).toBe(false));
});

describe('isSingleThreaded', () => {
  it('flags open projects with one person', () =>
    expect(isSingleThreaded(proj(), people)).toBe(true));
  it('flags open projects with nobody', () =>
    expect(isSingleThreaded(proj({ stakeholderIds: [] }), people)).toBe(true));
  it('ignores won projects', () =>
    expect(isSingleThreaded(proj({ status: 'Active', stakeholderIds: [] }), people)).toBe(false));
  it('does not count archived people', () =>
    expect(isSingleThreaded(proj({ stakeholderIds: ['p1', 'gone'] }), people)).toBe(true));
  it('clears with two active people', () =>
    expect(isSingleThreaded(proj({ stakeholderIds: ['p1', 'p2'] }), people)).toBe(false));
});

describe('projectRevenue', () => {
  it('sums the approved quotes on the project', () =>
    expect(
      projectRevenue(proj({ id: 'a' }), [approvedQuote('a', 1000), approvedQuote('b', 500)]),
    ).toBe(1000));
});
