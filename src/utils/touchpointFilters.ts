import type { Engagement } from '@/types';
import type { FilterSchema } from '@/utils/filters';
import { matchesTouchpoint } from '@/utils/touchpointQuery';

export type TouchpointFilters = {
  q: string;
  scope: string;
  subUnits: boolean;
  typeIds: string[];
  staffIds: string[];
  stakeholderIds: string[];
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
  stakeholderIds: 'string[]',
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
  list: Engagement[],
  f: Partial<TouchpointFilters>,
): Engagement[] =>
  list
    .filter((e) => matchesTouchpoint(e, f))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
    );
