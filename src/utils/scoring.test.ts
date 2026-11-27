import { describe, expect, it } from 'vitest';
import type { ScoreSnapshot } from '@/types';
import type { CompositeDimension, RatingDimension, ScoringModel } from '@/types/scoring';
import {
  buildScoreSnapshot,
  compositeTotal,
  dimensionsFor,
  isRescoreDue,
  mapValue,
  normaliseToScale,
  resolveTier,
  validateScoringModel,
} from '@/utils/scoring';

const labels05 = {
  0: 'None',
  1: 'Limited',
  2: 'Reasonable',
  3: 'Good',
  4: 'Excellent',
  5: 'Trusted',
};

const influence: CompositeDimension = {
  id: 'influence',
  kind: 'composite',
  name: 'Influence',
  appliesTo: ['stakeholder'],
  factors: [
    { id: 'dp', name: 'Decision power', lowLabel: 'No say', highLabel: 'Signs off' },
    { id: 'reach', name: 'Reach', lowLabel: 'One team', highLabel: 'C-suite' },
    { id: 'pipe', name: 'Pipeline access', lowLabel: 'None', highLabel: 'High value' },
    { id: 'adv', name: 'Advocacy', lowLabel: 'Unaware', highLabel: 'Unprompted' },
  ],
  factorScale: { min: 1, max: 5, labels: {} },
  tiers: [
    { id: 't3', name: 'Tier 3', minTotal: 4, color: 'gray' },
    { id: 't1', name: 'Tier 1', minTotal: 16, color: 'purple' },
    { id: 't2', name: 'Tier 2', minTotal: 11, color: 'blue' },
  ],
  color: 'purple',
};

const rel: RatingDimension = {
  id: 'rel',
  kind: 'rating',
  name: 'Relationship level',
  appliesTo: ['stakeholder'],
  scale: { min: 0, max: 5, labels: labels05 },
  color: 'green',
};

const acct: RatingDimension = {
  ...rel,
  id: 'acct',
  name: 'Account importance',
  appliesTo: ['organisation'],
};
const old: RatingDimension = { ...rel, id: 'old', name: 'Old', archived: true };

const model: ScoringModel = {
  dimensions: [rel, influence, acct, old],
  map: { xDimensionId: 'rel', yDimensionId: 'influence', quadrantLabels: ['a', 'b', 'c', 'd'] },
  opportunityValueScale: { min: 0, max: 5, labels: {} },
};

const meta = { id: 'scr_1', scoredAt: '2026-11-27T10:00:00.000Z', scoredBy: 'st_1' };
const snap: ScoreSnapshot = {
  ...meta,
  values: { rel: 3 },
  factorValues: {},
  totals: { influence: 16 },
  tierIds: {},
};

describe('tiers and totals', () => {
  it.each([
    [16, 't1'],
    [15, 't2'],
    [11, 't2'],
    [10, 't3'],
    [4, 't3'],
  ])('tiers %i as %s', (total, tier) => expect(resolveTier(influence, total)?.id).toBe(tier));
  it('returns no tier below the lowest band or when unscored', () => {
    expect(resolveTier(influence, 3)).toBeUndefined();
    expect(resolveTier(influence, undefined)).toBeUndefined();
  });
  it('sums every active factor', () =>
    expect(compositeTotal(influence, { dp: 5, reach: 4, pipe: 3, adv: 2 })).toBe(14));
  it('needs every active factor', () =>
    expect(compositeTotal(influence, { dp: 5, reach: 5, pipe: 5 })).toBeUndefined());
  it('ignores archived factors', () => {
    const withArchivedAdv: CompositeDimension = {
      ...influence,
      factors: influence.factors.map((f) => (f.id === 'adv' ? { ...f, archived: true } : f)),
    };
    expect(compositeTotal(withArchivedAdv, { dp: 5, reach: 5, pipe: 5 })).toBe(15);
  });
});

describe('scales', () => {
  it('normalises 4–20 onto 0–5', () =>
    expect(normaliseToScale(16, { min: 4, max: 20 }, { min: 0, max: 5 })).toBe(3.75));
  it('clamps out-of-range values', () =>
    expect(normaliseToScale(30, { min: 4, max: 20 }, { min: 0, max: 1 })).toBe(1));
  it('maps ratings and composites onto a target scale', () => {
    expect(mapValue(rel, snap, { min: 0, max: 1 })).toBe(0.6);
    expect(mapValue(influence, snap, { min: 0, max: 1 })).toBe(0.75);
    expect(mapValue(rel, undefined, { min: 0, max: 1 })).toBeUndefined();
  });
});

describe('dimensionsFor', () => {
  it('filters by subject and archive', () =>
    expect(dimensionsFor(model, 'organisation').map((d) => d.id)).toEqual(['acct']));
  it('keeps model order for people', () =>
    expect(dimensionsFor(model, 'stakeholder').map((d) => d.id)).toEqual(['rel', 'influence']));
  it('returns nothing without a model', () =>
    expect(dimensionsFor(null, 'stakeholder')).toEqual([]));
});

describe('buildScoreSnapshot', () => {
  it('builds a snapshot with computed totals and tiers', () => {
    const s = buildScoreSnapshot(
      model,
      'stakeholder',
      { values: { rel: 3, acct: 4 }, factorValues: { dp: 4, reach: 4, pipe: 4, adv: 4 } },
      meta,
    );
    expect(s.totals).toEqual({ influence: 16 });
    expect(s.tierIds).toEqual({ influence: 't1' });
    expect(s.values).toEqual({ rel: 3 });
    expect(s).toMatchObject(meta);
  });
  it('omits totals for incomplete composites', () => {
    const s = buildScoreSnapshot(
      model,
      'stakeholder',
      { values: {}, factorValues: { dp: 4 } },
      meta,
    );
    expect(s.totals).toEqual({});
    expect(s.factorValues).toEqual({ dp: 4 });
  });
});

describe('isRescoreDue', () => {
  const now = new Date('2026-11-27T12:00:00Z');
  it('is due when never scored', () => expect(isRescoreDue(undefined, 30, now)).toBe(true));
  it('is due when stale', () =>
    expect(isRescoreDue({ ...snap, scoredAt: '2026-10-27T11:00:00Z' }, 30, now)).toBe(true));
  it('is not due when recent', () =>
    expect(isRescoreDue({ ...snap, scoredAt: '2026-10-30T12:00:00Z' }, 30, now)).toBe(false));
});

describe('validateScoringModel', () => {
  it('accepts the fixture model', () => expect(validateScoringModel(model)).toEqual([]));
  it('reports invalid map axes', () =>
    expect(
      validateScoringModel({
        ...model,
        map: { xDimensionId: 'old', yDimensionId: 'nope', quadrantLabels: ['a', 'b', 'c', 'd'] },
      }),
    ).toEqual(
      expect.arrayContaining([
        'Map X axis must be an active people dimension.',
        'Map Y axis must be an active people dimension.',
      ]),
    ));
  it('rejects collapsed scales', () =>
    expect(
      validateScoringModel({
        ...model,
        dimensions: [{ ...rel, scale: { min: 5, max: 5, labels: {} } }, influence],
      }),
    ).toContain('"Relationship level" scale minimum must be below its maximum.'));
  it('rejects duplicate tier minimums', () =>
    expect(
      validateScoringModel({
        ...model,
        dimensions: [
          rel,
          {
            ...influence,
            tiers: [...influence.tiers, { id: 'tx', name: 'X', minTotal: 16, color: 'red' }],
          },
        ],
      }),
    ).toContain('"Influence" tiers must have distinct minimum totals.'));
  it('rejects labels outside the scale', () =>
    expect(
      validateScoringModel({
        ...model,
        dimensions: [{ ...rel, scale: { min: 0, max: 5, labels: { 7: 'Too high' } } }, influence],
      }),
    ).toContain('"Relationship level" has a label outside its scale.'));
  it('requires an active factor', () =>
    expect(
      validateScoringModel({
        ...model,
        dimensions: [rel, { ...influence, factors: [] }],
      }),
    ).toContain('"Influence" needs at least one active factor.'));
});
