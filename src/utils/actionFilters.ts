import type { ActionItem } from '@/types';
import { matchesAction, type ActionMatchContext } from '@/utils/actionQuery';
import { isOverdue } from '@/utils/cadence';
import { addDays, formatDateKey } from '@/utils/date';
import type { FilterSchema } from '@/utils/filters';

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

/**
 * Filters actions with the list's shared predicate (`matchesAction`): soonest due first, done ones most recently completed first.
 */
export const filterActions = (
  list: ActionItem[],
  f: Partial<ActionFilters>,
  ctx: ActionMatchContext,
): ActionItem[] =>
  list
    .filter((a) => matchesAction(a, f, ctx))
    .sort((a, b) =>
      a.completedAt && b.completedAt
        ? b.completedAt.localeCompare(a.completedAt)
        : Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt)) ||
          a.dueDate.localeCompare(b.dueDate),
    );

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
