import { describe, expect, it } from 'vitest';
import { cursorRangeLabel, pageNumbers, paginate, type CursorPage } from '@/utils/pagination';

const items = Array.from({ length: 53 }, (_, i) => i + 1);

describe('paginate', () => {
  it('returns the requested page and where it sits in the list', () =>
    expect(paginate(items, 2, 25)).toEqual({
      items: items.slice(25, 50),
      page: 2,
      totalPages: 3,
      total: 53,
      from: 26,
      to: 50,
    }));
  it('clamps a page past the end to the last page', () =>
    expect(paginate(items, 9, 25)).toMatchObject({ page: 3, from: 51, to: 53 }));
  it('clamps a page below one to the first page', () =>
    expect(paginate(items, 0, 25)).toMatchObject({ page: 1, from: 1, to: 25 }));
  it('treats an empty list as one empty page', () =>
    expect(paginate([], 3, 25)).toEqual({
      items: [],
      page: 1,
      totalPages: 1,
      total: 0,
      from: 0,
      to: 0,
    }));
});

describe('pageNumbers', () => {
  it('lists every page when there are few', () =>
    expect(pageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]));
  it('keeps the first, last and neighbours of the current page, with gaps', () =>
    expect(pageNumbers(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]));
  it('shows a single missing page instead of a gap', () =>
    expect(pageNumbers(4, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]));
});

describe('cursorRangeLabel', () => {
  const page = (extra: Partial<CursorPage<number>> = {}): CursorPage<number> => ({
    items: [1, 2],
    from: 26,
    to: 50,
    hasPrev: true,
    hasNext: true,
    ...extra,
  });
  it('includes the total and noun when known', () =>
    expect(cursorRangeLabel(page({ total: 312 }), 'touchpoints')).toBe(
      'Showing 26–50 of 312 touchpoints',
    ));
  it('shows only the range without a total', () =>
    expect(cursorRangeLabel(page(), 'touchpoints')).toBe('Showing 26–50'));
  it('is empty for an empty page', () => expect(cursorRangeLabel(page({ items: [] }))).toBe(''));
});
