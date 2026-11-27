import { describe, expect, it } from 'vitest';
import { periodRange } from '@/utils/date';

const now = new Date(2026, 10, 27, 15, 0);

describe('periodRange', () => {
  it('week is Monday to Sunday inclusive', () =>
    expect(periodRange('week', now)).toEqual({
      start: new Date(2026, 10, 23, 0, 0, 0, 0),
      end: new Date(2026, 10, 29, 23, 59, 59, 999),
    }));
  it('month covers the calendar month', () =>
    expect(periodRange('month', now)).toEqual({
      start: new Date(2026, 10, 1, 0, 0, 0, 0),
      end: new Date(2026, 10, 30, 23, 59, 59, 999),
    }));
  it('quarter covers October to December', () =>
    expect(periodRange('quarter', now)).toEqual({
      start: new Date(2026, 9, 1, 0, 0, 0, 0),
      end: new Date(2026, 11, 31, 23, 59, 59, 999),
    }));
  it('year covers the calendar year', () =>
    expect(periodRange('year', now)).toEqual({
      start: new Date(2026, 0, 1, 0, 0, 0, 0),
      end: new Date(2026, 11, 31, 23, 59, 59, 999),
    }));
  it('starts the week on Monday when today is Sunday', () =>
    expect(periodRange('week', new Date(2026, 10, 29, 9)).start).toEqual(new Date(2026, 10, 23)));
});
