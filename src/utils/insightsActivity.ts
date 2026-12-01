// The Insights activity figures the `crmInsights` callable returns (spec §6), and the pure helpers
// that choose how it reads them and compute them from records. Two fixed rules pick the read mode:
// - People filters set: read those people's touchpoints, actions and level history once (readPeople).
// - Otherwise every figure is a count(), except under a unit scope, where the staff and field
//   breakdowns can't add a second array-contains. Then the scope's touchpoints in the range are read
//   once and every touchpoint figure is grouped from them in memory (readScoped).
import type { ActionItem, Engagement, LevelHistoryEntry } from '@/types';
import { fieldValueKey, isCompletedOnTime } from '@/utils/crmDerived';
import { NO_VALUE } from '@/utils/customFields';
import { formatDateKey, parseLocalDate } from '@/utils/date';
import { levelDirection } from '@/utils/levels';

/** What Insights asks the callable for: the resolved range, the scope or people, and what to count. */
export type InsightsActivityInput = {
  /** Inclusive date keys. */
  range: { from: string; to: string };
  today: string;
  scope?: { unitId: string; includeSubUnits: boolean };
  /** The people matching the people filters; set only when a people filter is. */
  personIds?: string[];
  /** The people in the unit scope, archived included, for level history. */
  scopePersonIds?: string[];
  typeIds: string[];
  introductionTypeIds: string[];
  staffIds: string[];
  /** Reportable people or organisation fields and every value they can hold. */
  fields: Array<{ id: string; values: string[] }>;
};

/** The activity figures Insights shows for a period. */
export type InsightsActivity = {
  touchpoints: number;
  byType: Record<string, number>;
  untyped: number;
  introductions: number;
  byStaff: Record<string, { touchpoints: number; introductions: number }>;
  /** Per field, touchpoints per value id, with `none` for no answer. Zero counts are left out. */
  byField: Record<string, Record<string, number>>;
  steps: { due: number; onTime: number };
  levels: { up: number; down: number };
  /** A bounded read hit its cap, so the read figures are a lower bound. */
  truncated: boolean;
};

/** How the callable reads: all counts, one read of the scope's touchpoints, or the people's activity. */
export type InsightsReadMode = 'count' | 'readScoped' | 'readPeople';

/** Picks the read mode by the two fixed rules in the module comment. */
export function insightsReadMode(
  input: Pick<InsightsActivityInput, 'personIds' | 'scope'>,
): InsightsReadMode {
  if (input.personIds) return 'readPeople';
  return input.scope ? 'readScoped' : 'count';
}

/** A range as query bounds: `>= from` and `< toExclusive`, so timestamps on the last day still match. */
export function rangeBounds(range: InsightsActivityInput['range']): {
  from: string;
  toExclusive: string;
} {
  const end = parseLocalDate(range.to);
  end.setDate(end.getDate() + 1);
  return { from: range.from, toExclusive: formatDateKey(end) };
}

const inBounds = (value: string | undefined, bounds: ReturnType<typeof rangeBounds>): boolean =>
  typeof value === 'string' && value >= bounds.from && value < bounds.toExclusive;

const uniqueById = <T extends { id: string }>(records: readonly T[]): T[] => [
  ...new Map(records.map((r) => [r.id, r])).values(),
];

/** The touchpoint types counted on their own: the listed types plus the introduction types. */
export function countedTypeIds(
  input: Pick<InsightsActivityInput, 'typeIds' | 'introductionTypeIds'>,
): string[] {
  return [...new Set([...input.typeIds, ...input.introductionTypeIds])];
}

/** Adds the untyped and introduction totals that follow from the per-type counts. */
export function withTypeTotals(
  touchpoints: number,
  byType: Record<string, number>,
  introductionTypeIds: readonly string[],
): Pick<InsightsActivity, 'touchpoints' | 'byType' | 'untyped' | 'introductions'> {
  const typed = Object.values(byType).reduce((sum, n) => sum + n, 0);
  const introductions = introductionTypeIds.reduce((sum, id) => sum + (byType[id] ?? 0), 0);
  return { touchpoints, byType, untyped: touchpoints - typed, introductions };
}

/** The answer keys counted for each listed field: one per value, plus the none key. */
export function fieldCountKeys(
  field: InsightsActivityInput['fields'][number],
): Array<{ valueId: string; key: string }> {
  return [
    ...field.values.map((value) => ({ valueId: value, key: fieldValueKey(field.id, value) })),
    { valueId: NO_VALUE, key: fieldValueKey(field.id) },
  ];
}

const nonZero = (counts: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));

/** Groups touchpoints already narrowed to the scope into every touchpoint figure. */
export function touchpointFigures(
  records: ReadonlyArray<
    Pick<Engagement, 'id' | 'date' | 'typeId' | 'internalAttendeeIds' | 'fieldValueKeys'>
  >,
  input: InsightsActivityInput,
): Pick<
  InsightsActivity,
  'touchpoints' | 'byType' | 'untyped' | 'introductions' | 'byStaff' | 'byField'
> {
  const bounds = rangeBounds(input.range);
  const touchpoints = uniqueById(records).filter((e) => inBounds(e.date, bounds));
  const introTypes = new Set(input.introductionTypeIds);
  const typeIds = countedTypeIds(input);
  const byType = Object.fromEntries(
    typeIds.map((id) => [id, touchpoints.filter((e) => e.typeId === id).length]),
  );
  const staff = new Set(input.staffIds);
  const byStaff: InsightsActivity['byStaff'] = {};
  for (const e of touchpoints) {
    for (const staffId of new Set(e.internalAttendeeIds ?? [])) {
      if (!staff.has(staffId)) continue;
      const entry = (byStaff[staffId] ??= { touchpoints: 0, introductions: 0 });
      entry.touchpoints += 1;
      if (e.typeId && introTypes.has(e.typeId)) entry.introductions += 1;
    }
  }
  const byField: InsightsActivity['byField'] = {};
  for (const field of input.fields) {
    const counts: Record<string, number> = {};
    for (const { valueId, key } of fieldCountKeys(field)) {
      counts[valueId] = touchpoints.filter((e) => e.fieldValueKeys?.includes(key)).length;
    }
    byField[field.id] = nonZero(counts);
  }
  return {
    ...withTypeTotals(touchpoints.length, nonZero(byType), input.introductionTypeIds),
    byStaff,
    byField,
  };
}

/** Counts next steps due in the range and those completed on time. */
export function stepFigures(
  records: ReadonlyArray<Pick<ActionItem, 'id' | 'dueDate' | 'completedAt'>>,
  input: Pick<InsightsActivityInput, 'range'>,
): InsightsActivity['steps'] {
  const bounds = rangeBounds(input.range);
  const due = uniqueById(records).filter((a) => inBounds(a.dueDate, bounds));
  return { due: due.length, onTime: due.filter(isCompletedOnTime).length };
}

/** Counts people's relationship-level moves up and down in the range; first ratings don't count. */
export function levelFigures(
  records: ReadonlyArray<LevelHistoryEntry>,
  input: Pick<InsightsActivityInput, 'range'>,
): InsightsActivity['levels'] {
  const bounds = rangeBounds(input.range);
  const levels = { up: 0, down: 0 };
  for (const h of uniqueById(records)) {
    if (h.subjectType !== 'stakeholder' || h.level !== 'relationship') continue;
    if (!inBounds(h.changedAt, bounds)) continue;
    const direction = levelDirection(h.from, h.to);
    if (direction === 'up') levels.up += 1;
    else if (direction === 'down') levels.down += 1;
  }
  return levels;
}

/** Computes every activity figure from records already narrowed to the scope or people, de-duplicated by id. */
export function activityFromRecords(
  touchpoints: ReadonlyArray<Engagement>,
  actions: ReadonlyArray<ActionItem>,
  levelHistory: ReadonlyArray<LevelHistoryEntry>,
  input: InsightsActivityInput,
): InsightsActivity {
  return {
    ...touchpointFigures(touchpoints, input),
    steps: stepFigures(actions, input),
    levels: levelFigures(levelHistory, input),
    truncated: false,
  };
}
