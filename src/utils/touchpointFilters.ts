import type { Touchpoint } from '@/types';
import type { FilterSchema } from '@/utils/filters';
import { matchesTouchpoint } from '@/utils/touchpointQuery';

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
