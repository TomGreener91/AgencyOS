import type { CrmSettings, Person } from '@/types';
import { isInactive, isOverdue } from '@/utils/cadence';
import { diffCalendarDays, parseLocalDate } from '@/utils/date';

/** A next step due within this many days (and not yet overdue) is shown as upcoming. */
export const UPCOMING_WITHIN_DAYS = 7;

export type PersonCardState =
  'archived' | 'overdue' | 'upcoming' | 'checkInDue' | 'scheduled' | 'onTrack';

const isWithinDays = (isoDate: string, now: Date, days: number): boolean => {
  const due = parseLocalDate(isoDate);
  if (Number.isNaN(due.getTime())) return false;
  return diffCalendarDays(now, due) <= days;
};

/**
 * Picks the one status a person card leads with, most urgent first, so its colour and footer agree.
 */
export const personCardState = (
  person: Person,
  settings: CrmSettings,
  now: Date,
): PersonCardState => {
  if (person.archived) return 'archived';
  if (isOverdue(person.nextStepDueAt, now)) return 'overdue';
  if (person.nextStepDueAt && isWithinDays(person.nextStepDueAt, now, UPCOMING_WITHIN_DAYS)) {
    return 'upcoming';
  }
  if (isInactive(person, settings, now)) return 'checkInDue';
  return person.nextStepDueAt ? 'scheduled' : 'onTrack';
};

/**
 * Reports whether an organisation has gone past the workspace contact window (never touched counts).
 */
export const isOrgCheckInDue = (
  lastTouchedAt: string | undefined,
  settings: CrmSettings,
  now: Date,
): boolean => {
  if (!lastTouchedAt) return true;
  const last = parseLocalDate(lastTouchedAt);
  if (Number.isNaN(last.getTime())) return true;
  return diffCalendarDays(last, now) > settings.inactiveAfterDays;
};

/** Left-edge colours for CRM cards, keyed by how much attention the record needs. */
export const CARD_ACCENT = {
  muted: '#94a3b8',
  danger: '#ef4444',
  warning: '#f59e0b',
  success: '#10b981',
} as const;

/** Footer band colour of a CRM card. */
export type CardTone = 'neutral' | 'warning' | 'danger';
