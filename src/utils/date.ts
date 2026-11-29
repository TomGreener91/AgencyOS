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

export type CrmPeriod =
  | 'week'
  | 'month'
  | 'quarter'
  | 'last_quarter'
  | 'year'
  | 'last_year'
  | 'last_12_months'
  | 'all';

export type DateRangeValue =
  | { preset: CrmPeriod; from?: undefined; to?: undefined }
  | { preset: 'custom'; from: string; to: string };

export const CRM_PERIOD_PRESETS: ReadonlyArray<{ value: CrmPeriod; label: string; prose: string }> =
  [
    { value: 'week', label: 'This Week', prose: 'this week' },
    { value: 'month', label: 'This Month', prose: 'this month' },
    { value: 'quarter', label: 'This Quarter', prose: 'this quarter' },
    { value: 'last_quarter', label: 'Last Quarter', prose: 'last quarter' },
    { value: 'year', label: 'This Year', prose: 'this year' },
    { value: 'last_year', label: 'Last Year', prose: 'last year' },
    { value: 'last_12_months', label: 'Last 12 Months', prose: 'in the last 12 months' },
    { value: 'all', label: 'All Time', prose: 'all time' },
  ];

/**
 * Returns the local calendar date range (end-inclusive) for a CRM preset period relative to `now`.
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
    case 'last_quarter': {
      const first = m - (m % 3) - 3;
      return { start: new Date(y, first, 1), end: new Date(y, first + 3, 0, 23, 59, 59, 999) };
    }
    case 'year':
      return { start: new Date(y, 0, 1), end: new Date(y, 11, 31, 23, 59, 59, 999) };
    case 'last_year':
      return { start: new Date(y - 1, 0, 1), end: new Date(y - 1, 11, 31, 23, 59, 59, 999) };
    case 'last_12_months':
      return {
        start: new Date(y - 1, m, now.getDate()),
        end: new Date(y, m, now.getDate(), 23, 59, 59, 999),
      };
    case 'all':
      return { start: new Date(2000, 0, 1), end: new Date(2100, 11, 31, 23, 59, 59, 999) };
  }
};

/**
 * Resolves a preset or custom date range value into inclusive local Date bounds.
 */
export const resolveDateRange = (value: DateRangeValue, now: Date): { start: Date; end: Date } => {
  if (value.preset !== 'custom') {
    return periodRange(value.preset, now);
  }
  const parsedStart = parseLocalDate(value.from);
  const parsedEnd = parseLocalDate(value.to);
  if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
    return periodRange('quarter', now);
  }
  const start = parsedStart <= parsedEnd ? parsedStart : parsedEnd;
  const end = parsedStart <= parsedEnd ? parsedEnd : parsedStart;
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

const formatCustomBound = (dateStr: string): string => {
  const parsed = parseLocalDate(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Formats a preset or custom date range as a trigger title or lowercase prose phrase.
 */
export const formatDateRangeLabel = (
  value: DateRangeValue,
  style: 'title' | 'prose' = 'title',
): string => {
  if (value.preset !== 'custom') {
    const preset = CRM_PERIOD_PRESETS.find((item) => item.value === value.preset);
    if (preset) return style === 'prose' ? preset.prose : preset.label;
    return style === 'prose' ? 'this quarter' : 'This Quarter';
  }
  const fromLabel = formatCustomBound(value.from);
  const toLabel = formatCustomBound(value.to);
  return `${fromLabel} – ${toLabel}`;
};
