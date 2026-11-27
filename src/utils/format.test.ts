import { describe, expect, it } from 'vitest';
import { formatCurrency, formatDate, formatRelativeDays } from '@/utils/format';

describe('formatCurrency', () => {
  it('rounds to whole pounds by default', () => expect(formatCurrency(1234.5)).toBe('£1,235'));
  it('honours decimals', () => expect(formatCurrency(1234.5, { decimals: 2 })).toBe('£1,234.50'));
  it('compacts large values', () =>
    expect(formatCurrency(1250000, { compact: true })).toBe('£1.3m'));
  it('formats negatives', () => expect(formatCurrency(-50)).toBe('-£50'));
});

describe('formatDate', () => {
  it('formats a calendar date in en-GB', () =>
    expect(formatDate('2026-04-14')).toBe('14 Apr 2026'));
  it('omits the year on request', () =>
    expect(formatDate('2026-04-14', { withYear: false })).toBe('14 Apr'));
});

describe('formatRelativeDays', () => {
  const now = new Date(2026, 10, 27, 15, 0);
  it('handles missing', () => expect(formatRelativeDays(undefined, now)).toBe('Never'));
  it('handles today', () => expect(formatRelativeDays('2026-11-27', now)).toBe('Today'));
  it('handles yesterday', () => expect(formatRelativeDays('2026-11-26', now)).toBe('Yesterday'));
  it('counts days', () => expect(formatRelativeDays('2026-11-22', now)).toBe('5 days ago'));
  it('accepts timestamps', () =>
    expect(formatRelativeDays('2026-11-20T09:00:00.000Z', now)).toBe('7 days ago'));
});
