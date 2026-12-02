import type { Touchpoint } from '@/types';
import type { FilterSchema } from '@/utils/filters';
import { normaliseSearchText } from '@/utils/text';

export type TouchpointFilters = {
  q: string;
  scope: string;
  subUnits: boolean;
  typeIds: string[];
  staffIds: string[];
  personIds: string[];
  shownProjectIds: string[];
  from: string;
  to: string;
  openActions: boolean;
};

export const TOUCHPOINT_FILTER_SCHEMA: FilterSchema<TouchpointFilters> = {
  q: 'string',
  scope: 'string',
  subUnits: 'boolean',
  typeIds: 'string[]',
  staffIds: 'string[]',
  personIds: 'string[]',
  shownProjectIds: 'string[]',
  from: 'string',
  to: 'string',
  openActions: 'boolean',
};

export const TOUCHPOINT_FILTER_DEFAULTS: Partial<TouchpointFilters> = { subUnits: true };

/** Whether a touchpoint passes every set filter of the Touchpoints list. */
export const matchesTouchpoint = (e: Touchpoint, f: Partial<TouchpointFilters>): boolean => {
  const scope = f.scope;
  if (scope && !((f.subUnits === false ? e.unitIds : e.scopeIds)?.includes(scope) ?? false)) {
    return false;
  }
  const people = f.personIds;
  if (people?.length && !people.some((id) => e.personIds?.includes(id))) return false;
  const staff = f.staffIds;
  if (
    staff?.length &&
    !staff.some((id) => e.internalAttendeeIds.includes(id) || e.createdBy === id)
  ) {
    return false;
  }
  const types = f.typeIds;
  if (types?.length && !types.includes(e.typeId ?? '')) return false;
  const shown = f.shownProjectIds;
  if (shown?.length && !shown.some((id) => e.shownProjectIds?.includes(id))) return false;
  if (f.from && e.date < f.from) return false;
  if (f.to && e.date > f.to) return false;
  if (f.openActions && e.hasOpenActions !== true) return false;
  const terms = normaliseSearchText(f.q ?? '')
    .split(' ')
    .filter(Boolean);
  const text = normaliseSearchText(`${e.subject} ${e.notes}`);
  return terms.every((term) => text.includes(term));
};

/**
 * Filters touchpoints with the list's shared predicate (`matchesTouchpoint`), returning newest first.
 */
export const filterTouchpoints = (
  list: Touchpoint[],
  f: Partial<TouchpointFilters>,
): Touchpoint[] =>
  list
    .filter((e) => matchesTouchpoint(e, f))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
    );
