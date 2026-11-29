import type { ActionItem, Engagement } from '@/types';
import type { FilterSchema } from '@/utils/filters';
import { descendantIdsOf, type OrgIndex } from '@/utils/orgTree';
import { normaliseSearchText } from '@/utils/text';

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
 * Filters touchpoints for the CRM list and timelines, returning newest first.
 */
export const filterTouchpoints = (
  list: Engagement[],
  f: Partial<TouchpointFilters>,
  ctx: { index: OrgIndex; actions?: ActionItem[] },
): Engagement[] => {
  const scope = f.scope
    ? f.subUnits === false
      ? new Set([f.scope])
      : descendantIdsOf(f.scope, ctx.index, { includeArchived: true })
    : null;
  const q = normaliseSearchText(f.q ?? '');
  const withOpenActions = new Set(
    (ctx.actions ?? []).flatMap((a) => (!a.completedAt && a.touchpointId ? [a.touchpointId] : [])),
  );

  return list
    .filter((e) => {
      if (scope && !scope.has(e.clientId)) return false;
      if (f.typeIds?.length && !f.typeIds.includes(e.typeId ?? '')) return false;
      if (
        f.staffIds?.length &&
        !f.staffIds.some((id) => e.internalAttendeeIds.includes(id) || e.createdBy === id)
      ) {
        return false;
      }
      if (
        f.stakeholderIds?.length &&
        !f.stakeholderIds.some((id) => e.stakeholderIds?.includes(id))
      ) {
        return false;
      }
      if (
        f.shownProjectIds?.length &&
        !f.shownProjectIds.some((id) => e.shownProjectIds?.includes(id))
      ) {
        return false;
      }
      if (f.from && e.date < f.from) return false;
      if (f.to && e.date > f.to) return false;
      if (f.openActions && !withOpenActions.has(e.id)) return false;
      if (
        q &&
        !q.split(' ').every((t) => normaliseSearchText(`${e.subject} ${e.notes}`).includes(t))
      ) {
        return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
    );
};
