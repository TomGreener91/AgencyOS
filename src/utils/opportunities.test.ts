import { describe, expect, it } from 'vitest';
import { approvedQuote, opp } from '@/test/crmFixtures';
import type { ConfigItem, Engagement, Stakeholder } from '@/types';
import {
  isInfluenced,
  isSingleThreaded,
  opportunityRevenue,
  stageCategory,
} from '@/utils/opportunities';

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

const stages = new Map<string, ConfigItem>([
  ['open', { id: 'open', name: 'Active', order: 1, category: 'open' }],
  ['won', { id: 'won', name: 'Won', order: 2, category: 'won' }],
]);

const people = new Map<string, Stakeholder>(
  [
    { id: 'p1', archived: false },
    { id: 'p2', archived: false },
    { id: 'gone', archived: true },
  ].map((p) => [p.id, p as Stakeholder]),
);

describe('isInfluenced', () => {
  it('counts a touchpoint on the involvement date', () =>
    expect(isInfluenced(opp({ involvedAt: '2026-06-01' }), [tp('2026-06-01', ['p1'])])).toBe(true));
  it('ignores touchpoints after involvement', () =>
    expect(isInfluenced(opp({ involvedAt: '2026-06-01' }), [tp('2026-06-02', ['p1'])])).toBe(
      false,
    ));
  it('ignores touchpoints with other people', () =>
    expect(isInfluenced(opp({ involvedAt: '2026-06-01' }), [tp('2026-05-01', ['p2'])])).toBe(
      false,
    ));
  it('needs an involvement date', () =>
    expect(isInfluenced(opp(), [tp('2026-01-01', ['p1'])])).toBe(false));
});

describe('isSingleThreaded', () => {
  it('flags open opportunities with one person', () =>
    expect(isSingleThreaded(opp(), stages, people)).toBe(true));
  it('flags open opportunities with nobody', () =>
    expect(isSingleThreaded(opp({ stakeholderIds: [] }), stages, people)).toBe(true));
  it('ignores won opportunities', () =>
    expect(isSingleThreaded(opp({ stageId: 'won', stakeholderIds: [] }), stages, people)).toBe(
      false,
    ));
  it('does not count archived people', () =>
    expect(isSingleThreaded(opp({ stakeholderIds: ['p1', 'gone'] }), stages, people)).toBe(true));
  it('clears with two active people', () =>
    expect(isSingleThreaded(opp({ stakeholderIds: ['p1', 'p2'] }), stages, people)).toBe(false));
});

describe('stageCategory', () => {
  it('reads the configured category', () => expect(stageCategory('won', stages)).toBe('won'));
  it('treats unknown stages as open', () => expect(stageCategory('nope', stages)).toBe('open'));
});

describe('opportunityRevenue', () => {
  it('sums approved quotes on linked projects', () =>
    expect(
      opportunityRevenue(opp({ projectIds: ['a', 'b'] }), [
        approvedQuote('a', 1000),
        approvedQuote('b', 500),
        approvedQuote('c', 9999),
      ]),
    ).toBe(1500));
});
