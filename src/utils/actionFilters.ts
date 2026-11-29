import type { ActionItem } from '@/types';
import { isOverdue } from '@/utils/cadence';
import { addDays, formatDateKey } from '@/utils/date';
import type { FilterSchema } from '@/utils/filters';
import { descendantIdsOf, type OrgIndex } from '@/utils/orgTree';
import { normaliseSearchText } from '@/utils/text';

export type ActionStatus = 'open' | 'overdue' | 'done' | 'all';

export type ActionFilters = {
  q: string;
  mine: boolean;
  status: ActionStatus;
  ownerIds: string[];
  scope: string;
  subUnits: boolean;
};

export const ACTION_FILTER_SCHEMA: FilterSchema<ActionFilters> = {
  q: 'string',
  mine: 'boolean',
  status: 'string',
  ownerIds: 'string[]',
  scope: 'string',
  subUnits: 'boolean',
};

export const ACTION_FILTER_DEFAULTS: Partial<ActionFilters> = {
  mine: true,
  status: 'open',
  subUnits: true,
};

export type ActionFilterContext = {
  index: OrgIndex;
  staffId?: string;
  now: Date;
  /** Each person's organisation unit, so actions on people count towards their unit. */
  personUnit: Map<string, string>;
  /** Extra text to search per action, e.g. its touchpoint subject and people's names. */
  describe?: (action: ActionItem) => string;
};

const matchesStatus = (a: ActionItem, status: ActionStatus, now: Date): boolean => {
  if (status === 'all') return true;
  if (status === 'done') return Boolean(a.completedAt);
  if (a.completedAt) return false;
  return status === 'open' || isOverdue(a.dueDate, now);
};

/**
 * Filters actions for the Actions page: open by default, soonest due first (done ones most recently completed first).
 */
export const filterActions = (
  list: ActionItem[],
  f: Partial<ActionFilters>,
  ctx: ActionFilterContext,
): ActionItem[] => {
  const status = f.status ?? 'open';
  const scope = f.scope
    ? f.subUnits === false
      ? new Set([f.scope])
      : descendantIdsOf(f.scope, ctx.index, { includeArchived: true })
    : null;
  const terms = normaliseSearchText(f.q ?? '')
    .split(' ')
    .filter(Boolean);

  return list
    .filter((a) => {
      if (!matchesStatus(a, status, ctx.now)) return false;
      if (f.mine && a.ownerId !== ctx.staffId) return false;
      if (f.ownerIds?.length && !f.ownerIds.includes(a.ownerId)) return false;
      if (
        scope &&
        !(a.clientId && scope.has(a.clientId)) &&
        !a.stakeholderIds.some((id) => scope.has(ctx.personUnit.get(id) ?? ''))
      ) {
        return false;
      }
      if (terms.length) {
        const text = normaliseSearchText(`${a.text} ${ctx.describe?.(a) ?? ''}`);
        if (!terms.every((t) => text.includes(t))) return false;
      }
      return true;
    })
    .sort((a, b) =>
      a.completedAt && b.completedAt
        ? b.completedAt.localeCompare(a.completedAt)
        : Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt)) ||
          a.dueDate.localeCompare(b.dueDate),
    );
};

export type ActionGroupKey = 'overdue' | 'week' | 'later' | 'done';

export const ACTION_GROUP_LABELS: Record<ActionGroupKey, string> = {
  overdue: 'Overdue',
  week: 'Due in the next 7 days',
  later: 'Later',
  done: 'Done',
};

/**
 * Buckets actions by urgency for display, keeping their order and skipping empty groups.
 */
export const groupActionsByDue = (
  list: ActionItem[],
  now: Date,
): { key: ActionGroupKey; items: ActionItem[] }[] => {
  const weekEnd = formatDateKey(addDays(now, 7));
  const groups: Record<ActionGroupKey, ActionItem[]> = {
    overdue: [],
    week: [],
    later: [],
    done: [],
  };
  for (const a of list) {
    if (a.completedAt) groups.done.push(a);
    else if (isOverdue(a.dueDate, now)) groups.overdue.push(a);
    else if (a.dueDate <= weekEnd) groups.week.push(a);
    else groups.later.push(a);
  }
  return (Object.keys(groups) as ActionGroupKey[])
    .filter((key) => groups[key].length)
    .map((key) => ({ key, items: groups[key] }));
};
