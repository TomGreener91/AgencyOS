import type { ScoreSnapshot } from '@/types/crm';
import type {
  CompositeDimension,
  RatingScale,
  ScoreDimension,
  ScoreFactor,
  ScoreSubject,
  ScoreTier,
  ScoringModel,
} from '@/types/scoring';

const MS_PER_DAY = 86_400_000;

type Range = { min: number; max: number };

/**
 * Lists active dimensions that apply to a subject, in model order.
 */
export const dimensionsFor = (
  model: ScoringModel | null,
  subject: ScoreSubject,
): ScoreDimension[] =>
  (model?.dimensions ?? []).filter((d) => !d.archived && d.appliesTo.includes(subject));

/**
 * Lists the factors of a composite dimension that are still scored.
 */
export const activeFactors = (dim: CompositeDimension): ScoreFactor[] =>
  dim.factors.filter((f) => !f.archived);

/**
 * Sums a composite's active factors; undefined unless every active factor has a value.
 */
export const compositeTotal = (
  dim: CompositeDimension,
  factorValues: Record<string, number>,
): number | undefined => {
  const factors = activeFactors(dim);
  if (factors.length === 0) return undefined;
  let total = 0;
  for (const factor of factors) {
    const value = factorValues[factor.id];
    if (typeof value !== 'number' || Number.isNaN(value)) return undefined;
    total += value;
  }
  return total;
};

/**
 * Picks the tier with the highest minimum total the score reaches.
 */
export const resolveTier = (dim: CompositeDimension, total?: number): ScoreTier | undefined => {
  if (total === undefined) return undefined;
  return [...dim.tiers]
    .sort((a, b) => b.minTotal - a.minTotal)
    .find((tier) => total >= tier.minTotal);
};

/**
 * Linearly maps a value from one range onto another, clamped to the target range.
 */
export const normaliseToScale = (value: number, from: Range, to: Range): number => {
  if (from.max === from.min) return to.min;
  const ratio = Math.min(1, Math.max(0, (value - from.min) / (from.max - from.min)));
  return to.min + ratio * (to.max - to.min);
};

const compositeRange = (dim: CompositeDimension): Range => {
  const count = activeFactors(dim).length;
  return { min: count * dim.factorScale.min, max: count * dim.factorScale.max };
};

/**
 * Reads a dimension's value from a snapshot onto a target scale (composites use their total).
 */
export const mapValue = (
  dim: ScoreDimension,
  snapshot: ScoreSnapshot | undefined,
  target: Range,
): number | undefined => {
  if (!snapshot) return undefined;
  if (dim.kind === 'rating') {
    const value = snapshot.values[dim.id];
    return typeof value === 'number' ? normaliseToScale(value, dim.scale, target) : undefined;
  }
  const total = snapshot.totals[dim.id];
  return typeof total === 'number'
    ? normaliseToScale(total, compositeRange(dim), target)
    : undefined;
};

/**
 * Builds a score snapshot for a subject, computing composite totals and tiers at save time.
 */
export const buildScoreSnapshot = (
  model: ScoringModel,
  subject: ScoreSubject,
  input: { values: Record<string, number>; factorValues: Record<string, number>; note?: string },
  meta: { id: string; scoredAt: string; scoredBy: string },
): ScoreSnapshot => {
  const snapshot: ScoreSnapshot = {
    ...meta,
    values: {},
    factorValues: {},
    totals: {},
    tierIds: {},
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  };
  for (const dim of dimensionsFor(model, subject)) {
    if (dim.kind === 'rating') {
      const value = input.values[dim.id];
      if (typeof value === 'number') snapshot.values[dim.id] = value;
      continue;
    }
    for (const factor of activeFactors(dim)) {
      const value = input.factorValues[factor.id];
      if (typeof value === 'number') snapshot.factorValues[factor.id] = value;
    }
    const total = compositeTotal(dim, snapshot.factorValues);
    if (total === undefined) continue;
    snapshot.totals[dim.id] = total;
    const tier = resolveTier(dim, total);
    if (tier) snapshot.tierIds[dim.id] = tier.id;
  }
  return snapshot;
};

/**
 * Reports whether a subject has never been scored or its latest score is older than the threshold.
 */
export const isRescoreDue = (
  latest: ScoreSnapshot | undefined,
  rescoreAfterDays: number,
  now: Date,
): boolean => {
  if (!latest) return true;
  const scoredAt = new Date(latest.scoredAt).getTime();
  if (Number.isNaN(scoredAt)) return true;
  return now.getTime() - scoredAt > rescoreAfterDays * MS_PER_DAY;
};

const scaleErrors = (name: string, scale: RatingScale): string[] => {
  const errors: string[] = [];
  if (!(scale.min < scale.max)) errors.push(`"${name}" scale minimum must be below its maximum.`);
  const outside = Object.keys(scale.labels).some((key) => {
    const n = Number(key);
    return n < scale.min || n > scale.max;
  });
  if (outside) errors.push(`"${name}" has a label outside its scale.`);
  return errors;
};

/**
 * Lists human-readable problems with a scoring model; an empty list means it can be saved.
 */
export const validateScoringModel = (model: ScoringModel): string[] => {
  const errors: string[] = [];
  for (const dim of model.dimensions) {
    if (!dim.name.trim()) errors.push('Every dimension needs a name.');
    if (dim.kind === 'rating') {
      errors.push(...scaleErrors(dim.name, dim.scale));
      continue;
    }
    errors.push(...scaleErrors(dim.name, dim.factorScale));
    if (!dim.archived && activeFactors(dim).length === 0) {
      errors.push(`"${dim.name}" needs at least one active factor.`);
    }
    const mins = dim.tiers.map((t) => t.minTotal);
    if (new Set(mins).size !== mins.length) {
      errors.push(`"${dim.name}" tiers must have distinct minimum totals.`);
    }
  }
  if (model.map) {
    const peopleIds = new Set(dimensionsFor(model, 'stakeholder').map((d) => d.id));
    if (!peopleIds.has(model.map.xDimensionId)) {
      errors.push('Map X axis must be an active people dimension.');
    }
    if (!peopleIds.has(model.map.yDimensionId)) {
      errors.push('Map Y axis must be an active people dimension.');
    }
  }
  if (!(model.opportunityValueScale.min < model.opportunityValueScale.max)) {
    errors.push('Opportunity value scale minimum must be below its maximum.');
  }
  return errors;
};

/**
 * Returns the tier id a snapshot reached on a composite dimension (or its first tier), else 'unscored'.
 */
export const tierKeyFor = (snapshot: ScoreSnapshot | undefined, dimensionId?: string): string => {
  const tiers = snapshot?.tierIds ?? {};
  const value = dimensionId ? tiers[dimensionId] : Object.values(tiers)[0];
  return value ?? 'unscored';
};
