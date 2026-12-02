// Plain, serialisable query plans for the CRM list callables. The planners in touchpointQuery.ts
// and actionQuery.ts describe which filters Firestore can run and which are checked after reading,
// so the browser and the Functions share one definition. Kept free of Firestore imports.
// The list request types live here too, so the API's Postgres lists can share them.
import type { ActionFilters } from '@/utils/actionFilters';
import type { TouchpointFilters } from '@/utils/touchpointFilters';

/** A Firestore operator the planners use. */
export type QueryOp = '==' | '<' | '<=' | '>=' | 'array-contains' | 'array-contains-any';

/** One `where` on a field. */
export type FieldClause = { field: string; op: QueryOp; value: unknown };

/** A `where`, or a disjunction of them (each disjunct is one `where`). */
export type QueryClause = FieldClause | { or: FieldClause[] };

/** One `orderBy`. The query builder adds a document-id tie-break in the last clause's direction. */
export type OrderClause = { field: string; dir: 'asc' | 'desc' };

/** What a planner returns: the query to run and the predicate for the filters it couldn't run. */
export type QueryPlan<T> = {
  where: QueryClause[];
  orderBy: OrderClause[];
  residual: (item: T) => boolean;
  /** True when `residual` filters nothing, so a `count()` of `where` is the exact total. */
  exact: boolean;
};

/** Where the next list page starts: the last row's sort value and document id. */
export type ListCursor = { sortValue: string; id: string };

/** One page from a list callable. `total` is present only when the plan was exact. */
export type ListPage<T> = {
  items: T[];
  nextCursor?: ListCursor;
  total?: number;
  truncated: boolean;
};

/** Most values Firestore allows in one `array-contains-any`, or disjuncts in one query. */
export const MAX_DISJUNCTS = 30;

/** Combines the checks a plan leaves to the reader into one predicate. */
export const residualOf = <T>(checks: readonly ((item: T) => boolean)[]): ((item: T) => boolean) =>
  checks.length === 0 ? () => true : (item) => checks.every((check) => check(item));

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
