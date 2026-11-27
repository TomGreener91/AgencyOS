import type { ContactCadence, CrmSettings, Stakeholder } from '@/types';
import { diffCalendarDays, parseLocalDate } from '@/utils/date';

/** Days in each generic contact-frequency option. */
export const CADENCE_DAYS: Record<ContactCadence, number> = {
  weekly: 7,
  monthly: 30,
  bimonthly: 61,
  quarterly: 91,
  half_yearly: 182,
  yearly: 365,
};

/** Display labels for each contact-frequency option. */
export const CADENCE_LABELS: Record<ContactCadence, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  bimonthly: 'Every two months',
  quarterly: 'Quarterly',
  half_yearly: 'Half-yearly',
  yearly: 'Yearly',
};

/**
 * Reports whether a calendar due date is before today (a step due today is not yet overdue).
 */
export const isOverdue = (dueDate: string | undefined, now: Date): boolean => {
  if (!dueDate) return false;
  const due = parseLocalDate(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return diffCalendarDays(due, now) > 0;
};

/**
 * Returns how many days a person can go without contact: their cadence, else the workspace threshold.
 */
export const contactWindowDays = (s: Stakeholder, settings: CrmSettings): number =>
  s.cadence ? CADENCE_DAYS[s.cadence] : settings.inactiveAfterDays;

const daysSinceTouch = (s: Stakeholder, now: Date): number | undefined => {
  if (!s.lastTouchpointAt) return undefined;
  const last = parseLocalDate(s.lastTouchpointAt);
  return Number.isNaN(last.getTime()) ? undefined : diffCalendarDays(last, now);
};

/**
 * Reports whether a person is past their contact window (never-touched counts as inactive).
 */
export const isInactive = (s: Stakeholder, settings: CrmSettings, now: Date): boolean => {
  const days = daysSinceTouch(s, now);
  return days === undefined || days > contactWindowDays(s, settings);
};

/**
 * Returns 1 for touched today, fading linearly to 0 at the end of the contact window (0 if never touched).
 */
export const recencyRatio = (s: Stakeholder, settings: CrmSettings, now: Date): number => {
  const days = daysSinceTouch(s, now);
  if (days === undefined) return 0;
  return Math.min(1, Math.max(0, 1 - days / contactWindowDays(s, settings)));
};
