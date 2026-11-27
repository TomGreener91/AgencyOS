import { diffCalendarDays, parseLocalDate } from '@/utils/date';

/**
 * Reports whether a calendar due date is before today (a step due today is not yet overdue).
 */
export const isOverdue = (dueDate: string | undefined, now: Date): boolean => {
  if (!dueDate) return false;
  const due = parseLocalDate(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return diffCalendarDays(due, now) > 0;
};
