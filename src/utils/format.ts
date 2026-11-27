import { diffCalendarDays, parseLocalDate } from '@/utils/date';

const LOCALE = 'en-GB';
const CURRENCY = 'GBP';

/**
 * Formats a money value in the workspace currency, whole units by default, optionally compact (e.g. £1.3M).
 */
export const formatCurrency = (
  value: number,
  options: { compact?: boolean; decimals?: number } = {},
): string => {
  const decimals = options.decimals ?? 0;
  const formatter = options.compact
    ? new Intl.NumberFormat(LOCALE, {
        style: 'currency',
        currency: CURRENCY,
        notation: 'compact',
        maximumFractionDigits: 1,
      })
    : new Intl.NumberFormat(LOCALE, {
        style: 'currency',
        currency: CURRENCY,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
  return formatter.format(value);
};

/**
 * Formats a calendar date or timestamp as a short workspace-locale date (e.g. 14 Apr 2026).
 */
export const formatDate = (isoDate: string, options: { withYear?: boolean } = {}): string => {
  const date = parseLocalDate(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, {
    day: 'numeric',
    month: 'short',
    ...(options.withYear === false ? {} : { year: 'numeric' }),
  }).format(date);
};

/**
 * Describes how many calendar days ago a date was, for "last touched" style labels.
 */
export const formatRelativeDays = (isoDate: string | undefined, now: Date): string => {
  if (!isoDate) return 'Never';
  const date = parseLocalDate(isoDate);
  if (Number.isNaN(date.getTime())) return 'Never';
  const days = diffCalendarDays(date, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
};
