import { describe, expect, it } from 'vitest';
import {
  browserFigures,
  callableFigures,
  parityCases,
  parityData,
  parityInput,
} from '@/test/insightsFixture';
import { scopeInsightsRecords } from '@/test/insightsReference';
import { activityFromRecords, insightsReadMode, rangeBounds } from '@/utils/insightsActivity';

describe('insightsReadMode', () => {
  it('reads people when a people filter is set, even under a unit scope', () => {
    expect(insightsReadMode({ personIds: [] })).toBe('readPeople');
    expect(
      insightsReadMode({ personIds: ['p1'], scope: { unitId: 'uk', includeSubUnits: true } }),
    ).toBe('readPeople');
  });
  it('reads the scope once under a unit scope, and counts otherwise', () => {
    expect(insightsReadMode({ scope: { unitId: 'uk', includeSubUnits: false } })).toBe(
      'readScoped',
    );
    expect(insightsReadMode({})).toBe('count');
  });
});

describe('rangeBounds', () => {
  it('ends the day after the inclusive end, across a month end', () => {
    expect(rangeBounds({ from: '2026-11-01', to: '2026-11-30' })).toEqual({
      from: '2026-11-01',
      toExclusive: '2026-12-01',
    });
  });
});

describe('activityFromRecords', () => {
  for (const { name, scope } of parityCases) {
    it(`matches the browser functions with ${name}`, () => {
      const data = scopeInsightsRecords(parityData, scope);
      const activity = activityFromRecords(
        // Duplicates, as overlapping id chunks return them, are counted once.
        [...data.engagements, ...data.engagements],
        data.actions,
        data.levelHistory,
        parityInput(scope),
      );
      expect(callableFigures(activity)).toEqual(browserFigures(scope));
    });
  }

  it('builds the request each case needs', () => {
    const [none, unit, people] = parityCases.map((c) => parityInput(c.scope));
    expect(none).not.toHaveProperty('personIds');
    expect(none).not.toHaveProperty('scope');
    expect(unit).toMatchObject({
      scope: { unitId: 'uk', includeSubUnits: true },
      scopePersonIds: ['p1', 'p2', 'p4'],
    });
    expect(people).toMatchObject({ personIds: ['p1', 'p3'] });
    expect(none?.introductionTypeIds).toEqual(['intro']);
    expect(none?.range).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });
});
