const MS_PER_DAY = 86_400_000;
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface IsoWeekInfo {
  isoYear: number;
  week: number;
}

/**
 * Parses a YYYY-MM-DD string (or ISO timestamp) into a local midnight Date without UTC day shifts.
 */
export const parseLocalDate = (dateStr: string): Date => {
  if (!dateStr) {
    return new Date(Number.NaN);
  }
  const match = DATE_ONLY_PATTERN.exec(dateStr.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return new Date(year, month, day, 0, 0, 0, 0);
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(Number.NaN);
  }
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
};

/**
 * Formats a Date as a local YYYY-MM-DD calendar key without UTC conversion.
 */
export const formatDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Returns the Monday (00:00:00 local) of the week containing the given date.
 */
export const getMonday = (d: Date): Date => {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  return copy;
};

/**
 * Returns a new Date offset by the given number of local calendar days.
 */
export const addDays = (date: Date, days: number): Date => {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  copy.setDate(copy.getDate() + days);
  return copy;
};

/**
 * Computes the signed whole-day calendar difference (end - start), immune to DST hour shifts.
 */
export const diffCalendarDays = (start: Date, end: Date): number => {
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcEnd = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((utcEnd - utcStart) / MS_PER_DAY);
};

/**
 * Computes the ISO-8601 week year and week number (1-53) for the given local calendar date.
 */
export const getIsoWeekInfo = (d: Date): IsoWeekInfo => {
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const isoYear = target.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
  return { isoYear, week };
};

/**
 * Checks whether the given date is a configured working day (1=Mon ... 7=Sun; defaults to Mon-Fri).
 */
export const isWorkingDay = (date: Date, workingDays?: number[]): boolean => {
  const day = date.getDay();
  const isoDay = day === 0 ? 7 : day;
  if (!workingDays || !Array.isArray(workingDays) || workingDays.length === 0) {
    return day !== 0 && day !== 6;
  }
  return workingDays.includes(isoDay);
};

/**
 * Counts inclusive working days between start and end (local calendar dates).
 */
export const getWorkingDaysCount = (start: Date, end: Date, workingDays?: number[]): number => {
  const current = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0);
  const targetEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 0, 0, 0, 0);
  if (Number.isNaN(current.getTime()) || Number.isNaN(targetEnd.getTime()) || current > targetEnd) {
    return 0;
  }

  let count = 0;
  while (current <= targetEnd) {
    if (isWorkingDay(current, workingDays)) {
      count += 1;
    }
    current.setDate(current.getDate() + 1);
  }
  return count;
};

export type CrmPeriod = 'week' | 'month' | 'quarter' | 'year';

/**
 * Returns the calendar week (Monday start), month, quarter or year containing `now`, end-inclusive.
 */
export const periodRange = (period: CrmPeriod, now: Date): { start: Date; end: Date } => {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (period) {
    case 'week': {
      const start = getMonday(now);
      const end = addDays(start, 6);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }
    case 'month':
      return { start: new Date(y, m, 1), end: new Date(y, m + 1, 0, 23, 59, 59, 999) };
    case 'quarter': {
      const first = m - (m % 3);
      return { start: new Date(y, first, 1), end: new Date(y, first + 3, 0, 23, 59, 59, 999) };
    }
    case 'year':
      return { start: new Date(y, 0, 1), end: new Date(y, 11, 31, 23, 59, 59, 999) };
  }
};
