// Request and response shapes of the API's paged Touchpoints and Actions lists, shared by the
// browser and the Postgres list queries.
import type { ActionFilters } from '@/utils/actionFilters';
import type { TouchpointFilters } from '@/utils/touchpointFilters';

/** Where the next list page starts: the last row's sort value and id. */
export type ListCursor = { sortValue: string; id: string };

/** One page from a list route. `total` is the exact count of matching rows. */
export type ListPage<T> = {
  items: T[];
  nextCursor?: ListCursor;
  total?: number;
  truncated: boolean;
};

/** One Touchpoints list request: the page's filters, size, start cursor and today's date key. */
export type TouchpointsPageInput = {
  filters: Partial<TouchpointFilters>;
  pageSize: number;
  cursor?: ListCursor;
  today: string;
};

/** One Actions list request: the page's filters, size, start cursor and today's date key. */
export type ActionsPageInput = {
  filters: Partial<ActionFilters>;
  pageSize: number;
  cursor?: ListCursor;
  today: string;
};
