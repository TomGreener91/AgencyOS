export type Page<T> = {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
  /** 1-based position of the first item shown, or 0 when there are none. */
  from: number;
  /** 1-based position of the last item shown, or 0 when there are none. */
  to: number;
};

/**
 * Slices one page out of a list, clamping the page into range so a shrinking list never shows an empty page.
 */
export const paginate = <T>(list: readonly T[], page: number, pageSize: number): Page<T> => {
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (current - 1) * pageSize;
  const items = list.slice(start, start + pageSize);
  return {
    items,
    page: current,
    totalPages,
    total,
    from: items.length ? start + 1 : 0,
    to: start + items.length,
  };
};

/** One page of a cursor-paged server list; `total` is known only when a count was fetched. */
export type CursorPage<T> = {
  items: T[];
  from: number;
  to: number;
  total?: number;
  hasPrev: boolean;
  hasNext: boolean;
};

/**
 * Labels a cursor page as "Showing 26–50 of 312 touchpoints", or "Showing 26–50" without a total.
 */
export const cursorRangeLabel = (page: CursorPage<unknown>, noun?: string): string => {
  if (page.items.length === 0) return '';
  const range = `Showing ${page.from}–${page.to}`;
  const suffix = noun ? ` ${noun}` : '';
  return page.total === undefined ? range : `${range} of ${page.total}${suffix}`;
};

const MAX_FULL_LIST = 7;

/**
 * Lists the page buttons to show: the first, the last and the current page's neighbours, with gaps between.
 */
export const pageNumbers = (current: number, totalPages: number): Array<number | 'gap'> => {
  if (totalPages <= MAX_FULL_LIST) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const shown = [...new Set([1, current - 1, current, current + 1, totalPages])]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);
  const result: Array<number | 'gap'> = [];
  for (const n of shown) {
    const previous = result[result.length - 1];
    if (typeof previous === 'number' && n - previous === 2) result.push(previous + 1);
    else if (typeof previous === 'number' && n - previous > 2) result.push('gap');
    result.push(n);
  }
  return result;
};
