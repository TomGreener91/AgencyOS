// The Touchpoints list's filter predicate and Firestore query plan, shared by the browser and the
// `queryTouchpoints` callable. Scope reads the trigger-stamped `scopeIds` / `unitIds` and "open
// actions" reads `hasOpenActions`, so matching needs no reference data.
import type { Engagement } from '@/types';
import {
  MAX_DISJUNCTS,
  residualOf,
  type FieldClause,
  type QueryClause,
  type QueryPlan,
} from '@/utils/queryPlan';
import { normaliseSearchText } from '@/utils/text';
import type { TouchpointFilters } from '@/utils/touchpointFilters';

/** An array filter that can drive the query as its one `array-contains`. */
export type DriverKind = 'scope' | 'people' | 'staff';

/** Driver preference when nothing else decides: scope, then people, then staff. */
export const DRIVER_ORDER: readonly DriverKind[] = ['scope', 'people', 'staff'];

// The staff driver is an OR of two disjuncts per staff member (attendee or author).
const MAX_STAFF_DRIVER_IDS = MAX_DISJUNCTS / 2;

type CheckKey = DriverKind | 'types' | 'shown' | 'from' | 'to' | 'openActions' | 'q';
type Check = (e: Engagement) => boolean;

/** A touchpoint query plan, plus the driver it used and every driver the filters allow. */
export type TouchpointQueryPlan = QueryPlan<Engagement> & {
  driver?: DriverKind;
  candidates: DriverKind[];
};

const searchText = (e: Engagement): string => normaliseSearchText(`${e.subject} ${e.notes}`);

const touchpointChecks = (f: Partial<TouchpointFilters>): Partial<Record<CheckKey, Check>> => {
  const checks: Partial<Record<CheckKey, Check>> = {};
  const scope = f.scope;
  if (scope) {
    checks.scope = (e) => (f.subUnits === false ? e.unitIds : e.scopeIds)?.includes(scope) ?? false;
  }
  const people = f.stakeholderIds;
  if (people?.length) checks.people = (e) => people.some((id) => e.stakeholderIds?.includes(id));
  const staff = f.staffIds;
  if (staff?.length) {
    checks.staff = (e) =>
      staff.some((id) => e.internalAttendeeIds.includes(id) || e.createdBy === id);
  }
  const types = f.typeIds;
  if (types?.length) checks.types = (e) => types.includes(e.typeId ?? '');
  const shown = f.shownProjectIds;
  if (shown?.length) checks.shown = (e) => shown.some((id) => e.shownProjectIds?.includes(id));
  const from = f.from;
  if (from) checks.from = (e) => e.date >= from;
  const to = f.to;
  if (to) checks.to = (e) => e.date <= to;
  if (f.openActions) checks.openActions = (e) => e.hasOpenActions === true;
  const terms = normaliseSearchText(f.q ?? '')
    .split(' ')
    .filter(Boolean);
  if (terms.length) checks.q = (e) => terms.every((t) => searchText(e).includes(t));
  return checks;
};

/** Whether a touchpoint passes every set filter of the Touchpoints list. */
export const matchesTouchpoint = (e: Engagement, f: Partial<TouchpointFilters>): boolean =>
  Object.values(touchpointChecks(f)).every((check) => check(e));

/** Lists the array filters that are set and small enough to drive the query, in preference order. */
const driverCandidates = (f: Partial<TouchpointFilters>): DriverKind[] => {
  const people = f.stakeholderIds?.length ?? 0;
  const staff = f.staffIds?.length ?? 0;
  const usable: Record<DriverKind, boolean> = {
    scope: Boolean(f.scope),
    people: people > 0 && people <= MAX_DISJUNCTS,
    staff: staff > 0 && staff <= MAX_STAFF_DRIVER_IDS,
  };
  return DRIVER_ORDER.filter((kind) => usable[kind]);
};

const driverClause = (kind: DriverKind, f: Partial<TouchpointFilters>): QueryClause => {
  if (kind === 'scope') {
    return {
      field: f.subUnits === false ? 'unitIds' : 'scopeIds',
      op: 'array-contains',
      value: f.scope,
    };
  }
  if (kind === 'people') {
    return { field: 'stakeholderIds', op: 'array-contains-any', value: f.stakeholderIds };
  }
  return {
    or: (f.staffIds ?? []).flatMap((id): FieldClause[] => [
      { field: 'internalAttendeeIds', op: 'array-contains', value: id },
      { field: 'createdBy', op: '==', value: id },
    ]),
  };
};

/**
 * Plans the Touchpoints list query: one driver array filter, the date range and a single type in
 * Firestore, newest first; everything else in `residual`.
 */
export const planTouchpointQuery = (
  f: Partial<TouchpointFilters>,
  driver?: DriverKind,
): TouchpointQueryPlan => {
  const candidates = driverCandidates(f);
  const chosen = driver && candidates.includes(driver) ? driver : candidates[0];
  const checks = touchpointChecks(f);
  const inQuery = new Set<CheckKey>();
  const where: QueryClause[] = [];

  if (chosen) {
    where.push(driverClause(chosen, f));
    inQuery.add(chosen);
  }
  if (f.typeIds?.length === 1) {
    where.push({ field: 'typeId', op: '==', value: f.typeIds[0] });
    inQuery.add('types');
  }
  if (f.from) {
    where.push({ field: 'date', op: '>=', value: f.from });
    inQuery.add('from');
  }
  if (f.to) {
    where.push({ field: 'date', op: '<=', value: f.to });
    inQuery.add('to');
  }

  const left = (Object.entries(checks) as [CheckKey, Check][])
    .filter(([key]) => !inQuery.has(key))
    .map(([, check]) => check);

  return {
    where,
    orderBy: [{ field: 'date', dir: 'desc' }],
    residual: residualOf(left),
    exact: left.length === 0,
    driver: chosen,
    candidates,
  };
};

/** Picks the driver with the smallest count, breaking ties in the order scope, people, staff. */
export const chooseDriver = (
  counts: Partial<Record<DriverKind, number>>,
): DriverKind | undefined => {
  let best: DriverKind | undefined;
  for (const kind of DRIVER_ORDER) {
    const count = counts[kind];
    if (count === undefined) continue;
    if (best === undefined || count < (counts[best] ?? Infinity)) best = kind;
  }
  return best;
};
