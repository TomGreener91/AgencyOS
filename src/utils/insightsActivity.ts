// The Insights activity figures the API counts (spec §6), and the pure helpers that compute them
// from records: the reference the server's counts are tested against.
import type { ActionItem, Touchpoint } from '@/types';
import { fieldValueKey, isCompletedOnTime } from '@/utils/crmDerived';
import { NO_VALUE } from '@/utils/customFields';
import { addDays, formatDateKey, parseLocalDate } from '@/utils/date';

/** What Insights asks the API for: the resolved range, the scope or people, and what to count. */
export type InsightsActivityInput = {
  /** Inclusive date keys. */
  range: { from: string; to: string };
  today: string;
  scope?: { unitId: string; includeSubUnits: boolean };
  /** The people matching the people filters; set only when a people filter is. */
  personIds?: string[];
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
  /** Actions due in the range, and those done by their due date. */
  steps: { due: number; onTime: number };
  /** Open actions today: per owner, with those overdue, and how many fall due within 7 days. */
  openActions: {
    byOwner: Record<string, { open: number; overdue: number }>;
    dueSoon: number;
  };
  /** The people and organisations with the most touchpoints in the range, busiest first. */
  engaged: {
    people: EngagedCount[];
    organisations: EngagedCount[];
  };
};

/** A record and how many touchpoints it had in the range. */
export type EngagedCount = { id: string; touchpoints: number };

/** How many people and organisations the most-engaged lists keep. */
export const ENGAGED_LIMIT = 8;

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

const busiest = (counts: Map<string, number>): EngagedCount[] =>
  [...counts]
    .map(([id, touchpoints]) => ({ id, touchpoints }))
    .sort((a, b) => b.touchpoints - a.touchpoints || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, ENGAGED_LIMIT);

const countInto = (counts: Map<string, number>, id: string): void => {
  counts.set(id, (counts.get(id) ?? 0) + 1);
};

/** Groups touchpoints already narrowed to the scope into every touchpoint figure. */
export function touchpointFigures(
  records: ReadonlyArray<
    Pick<
      Touchpoint,
      | 'id'
      | 'date'
      | 'typeId'
      | 'internalAttendeeIds'
      | 'fieldValueKeys'
      | 'personIds'
      | 'organisationId'
    >
  >,
  input: InsightsActivityInput,
): Pick<
  InsightsActivity,
  'touchpoints' | 'byType' | 'untyped' | 'introductions' | 'byStaff' | 'byField' | 'engaged'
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
  const matching = input.personIds ? new Set(input.personIds) : null;
  const perPerson = new Map<string, number>();
  const perOrganisation = new Map<string, number>();
  for (const e of touchpoints) {
    for (const id of new Set(e.personIds ?? [])) {
      if (!matching || matching.has(id)) countInto(perPerson, id);
    }
    if (e.organisationId) countInto(perOrganisation, e.organisationId);
  }
  return {
    ...withTypeTotals(touchpoints.length, nonZero(byType), input.introductionTypeIds),
    byStaff,
    byField,
    engaged: { people: busiest(perPerson), organisations: busiest(perOrganisation) },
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

/** Counts open actions per owner (with those overdue) and those due today or in the next 7 days. */
export function openActionFigures(
  records: ReadonlyArray<Pick<ActionItem, 'id' | 'dueDate' | 'completedAt' | 'ownerId'>>,
  input: Pick<InsightsActivityInput, 'today'>,
): InsightsActivity['openActions'] {
  const soonEnd = formatDateKey(addDays(parseLocalDate(input.today), 7));
  const byOwner: InsightsActivity['openActions']['byOwner'] = {};
  let dueSoon = 0;
  for (const a of uniqueById(records)) {
    if (a.completedAt) continue;
    const entry = (byOwner[a.ownerId] ??= { open: 0, overdue: 0 });
    entry.open += 1;
    if (a.dueDate < input.today) entry.overdue += 1;
    else if (a.dueDate <= soonEnd) dueSoon += 1;
  }
  return { byOwner, dueSoon };
}

/** Computes every activity figure from records already narrowed to the scope or people, de-duplicated by id. */
export function activityFromRecords(
  touchpoints: ReadonlyArray<Touchpoint>,
  actions: ReadonlyArray<ActionItem>,
  input: InsightsActivityInput,
): InsightsActivity {
  return {
    ...touchpointFigures(touchpoints, input),
    steps: stepFigures(actions, input),
    openActions: openActionFigures(actions, input),
  };
}
