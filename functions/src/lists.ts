// The Touchpoints and Actions list callables (spec §5). Each checks the caller's page permission,
// runs the shared query plan (src/utils/touchpointQuery.ts, actionQuery.ts) and reads in batches,
// applying the plan's residual, until the page is full, the results end or the scan cap is hit.
import { FieldPath, Filter, type DocumentSnapshot, type Query } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError } from 'firebase-functions/v2/https';
import type { ActionItem, Engagement, Permission, Staff } from '@/types';
import type { ActionFilters } from '@/utils/actionFilters';
import { planActionQuery } from '@/utils/actionQuery';
import { canAccess } from '@/utils/permissions';
import type { FieldClause, ListCursor, ListPage, QueryClause, QueryPlan } from '@/utils/queryPlan';
import type { TouchpointFilters } from '@/utils/touchpointFilters';
import {
  chooseDriver,
  planTouchpointQuery,
  type DriverKind,
  type TouchpointQueryPlan,
} from '@/utils/touchpointQuery';
import { db } from './admin';

/** Most documents one call reads before it stops and reports `truncated`. */
export const LIST_SCAN_CAP = 5000;
/** Largest page a caller may ask for. */
export const MAX_PAGE_SIZE = 100;
const BATCH_SIZE = 100;
const ROLES_CAP = 200;
const MAX_SEARCH_WORDS = 10;
const MAX_NAME_MATCHES = 200;
// The Touchpoints and Actions pages share this permission id (src/router/index.ts).
const LIST_PAGE_ID = 'engagements';

type ListInput<F> = { filters: Partial<F>; pageSize: number; cursor?: ListCursor; today: string };

/** Input to `queryTouchpoints`. */
export type TouchpointsInput = ListInput<TouchpointFilters>;

/** Input to `queryActions`: for each search word, the ids of people whose names contain it. */
export type ActionsInput = ListInput<ActionFilters> & { nameMatches?: string[][] };

/** Test seams: a lower scan cap. */
export type ListOptions = { scanCap?: number };

type Usage = { reads: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string');

const invalid = (message: string): HttpsError => new HttpsError('invalid-argument', message);

const readCursor = (value: unknown): ListCursor | undefined => {
  if (value === undefined || value === null) return undefined;
  if (isRecord(value) && typeof value.sortValue === 'string' && typeof value.id === 'string') {
    return { sortValue: value.sortValue, id: value.id };
  }
  throw invalid('cursor must be { sortValue, id }.');
};

const readListInput = <F>(data: unknown): ListInput<F> => {
  if (!isRecord(data)) throw invalid('Expected an object.');
  if (!isRecord(data.filters)) throw invalid('filters must be an object.');
  if (typeof data.today !== 'string') throw invalid('today must be a date key.');
  const pageSize = Number(data.pageSize);
  if (!Number.isInteger(pageSize) || pageSize < 1)
    throw invalid('pageSize must be a positive integer.');
  return {
    filters: data.filters as Partial<F>,
    pageSize: Math.min(pageSize, MAX_PAGE_SIZE),
    cursor: readCursor(data.cursor),
    today: data.today,
  };
};

const readNameMatches = (value: unknown): string[][] | undefined => {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.every(isStringList)) {
    throw invalid('nameMatches must be a list of id lists.');
  }
  return value.slice(0, MAX_SEARCH_WORDS).map((ids) => ids.slice(0, MAX_NAME_MATCHES));
};

/** Loads the caller's staff record and roles, and throws unless they may view the list pages. */
const requireListAccess = async (callerEmail: string | undefined, usage: Usage): Promise<Staff> => {
  if (!callerEmail) throw new HttpsError('unauthenticated', 'Sign in to read CRM lists.');
  const [found, roles] = await Promise.all([
    db.collection('staff').where('email', '==', callerEmail).limit(1).get(),
    db.collection('configurations').doc('master').collection('permissions').limit(ROLES_CAP).get(),
  ]);
  usage.reads += Math.max(1, found.size) + Math.max(1, roles.size);
  const staffDoc = found.docs[0];
  const staff = staffDoc ? ({ ...staffDoc.data(), id: staffDoc.id } as Staff) : undefined;
  const permissions = roles.docs.map((d) => ({ ...d.data(), id: d.id }) as Permission);
  if (!canAccess(staff, permissions, LIST_PAGE_ID)) {
    throw new HttpsError('permission-denied', 'You do not have access to CRM touchpoints.');
  }
  return staff as Staff;
};

const sortValueOf = (item: object, field: string): string => {
  const value = (item as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : '';
};

const toFilter = (c: FieldClause): Filter => Filter.where(c.field, c.op, c.value);

const filtered = (collection: string, where: QueryClause[]): Query => {
  let q: Query = db.collection(collection);
  for (const clause of where) {
    q = q.where('or' in clause ? Filter.or(...clause.or.map(toFilter)) : toFilter(clause));
  }
  return q;
};

/** Builds the Firestore query for a plan: its clauses, its order and a document-id tie-break. */
const buildQuery = <T>(collection: string, plan: QueryPlan<T>): Query => {
  let q = filtered(collection, plan.where);
  for (const order of plan.orderBy) q = q.orderBy(order.field, order.dir);
  const lastDir = plan.orderBy[plan.orderBy.length - 1]?.dir ?? 'asc';
  return q.orderBy(FieldPath.documentId(), lastDir);
};

const countWhere = async (
  collection: string,
  where: QueryClause[],
  usage: Usage,
): Promise<number> => {
  const snap = await filtered(collection, where).count().get();
  usage.reads += 1;
  return snap.data().count;
};

/**
 * Reads one page through a plan: batches of 100 (or just one more than the page when exact),
 * filtered by the residual, stopping at the page size, the end of the results or the scan cap.
 */
const scanPage = async <T extends { id: string }>(
  collection: string,
  plan: QueryPlan<T>,
  input: { pageSize: number; cursor?: ListCursor },
  scanCap: number,
  usage: Usage,
): Promise<{ items: T[]; nextCursor?: ListCursor; truncated: boolean }> => {
  const base = buildQuery(collection, plan);
  const sortField = plan.orderBy[0]?.field ?? 'id';
  const cursorOf = (item: T): ListCursor => ({
    sortValue: sortValueOf(item, sortField),
    id: item.id,
  });
  const withId = (doc: DocumentSnapshot): T => ({ ...doc.data(), id: doc.id }) as T;

  const items: T[] = [];
  let after = input.cursor;
  let scanned = 0;
  for (;;) {
    const room = scanCap - scanned;
    if (room <= 0) return { items, nextCursor: after, truncated: true };
    const want = Math.min(
      BATCH_SIZE,
      room,
      plan.exact ? input.pageSize - items.length + 1 : BATCH_SIZE,
    );
    const page = after ? base.startAfter(after.sortValue, after.id) : base;
    const snap = await page.limit(want).get();
    usage.reads += Math.max(1, snap.size);

    const docs = snap.docs.map(withId);
    let i = 0;
    for (; i < docs.length && items.length < input.pageSize; i += 1) {
      const doc = docs[i];
      scanned += 1;
      after = cursorOf(doc);
      if (plan.residual(doc)) items.push(doc);
    }
    if (items.length === input.pageSize) {
      // A full batch may have more beyond it; a short one has more only if its rest matches.
      const more = docs.slice(i).some(plan.residual) || docs.length === want;
      const last = items[items.length - 1];
      return { items, nextCursor: more ? cursorOf(last) : undefined, truncated: false };
    }
    if (docs.length < want) return { items, truncated: false };
  }
};

/** Serves one page of the Touchpoints list, reading through the cheaper of the set array filters. */
export async function handleQueryTouchpoints(
  callerEmail: string | undefined,
  data: unknown,
  opts: ListOptions = {},
): Promise<ListPage<Engagement>> {
  const started = Date.now();
  const usage: Usage = { reads: 0 };
  await requireListAccess(callerEmail, usage);
  const input = readListInput<TouchpointFilters>(data);

  let plan: TouchpointQueryPlan = planTouchpointQuery(input.filters);
  const counts: Partial<Record<DriverKind, number>> = {};
  if (plan.candidates.length > 1) {
    await Promise.all(
      plan.candidates.map(async (kind) => {
        counts[kind] = await countWhere(
          'engagements',
          planTouchpointQuery(input.filters, kind).where,
          usage,
        );
      }),
    );
    plan = planTouchpointQuery(input.filters, chooseDriver(counts));
  }

  const page = await scanPage('engagements', plan, input, opts.scanCap ?? LIST_SCAN_CAP, usage);
  const known = plan.driver ? counts[plan.driver] : undefined;
  const total = plan.exact
    ? (known ?? (await countWhere('engagements', plan.where, usage)))
    : undefined;

  logger.info('[crm] queryTouchpoints', {
    reads: usage.reads,
    ms: Date.now() - started,
    truncated: page.truncated,
    driver: plan.driver ?? null,
  });
  return total === undefined ? page : { ...page, total };
}

/** Serves one page of the Actions list for the caller, whose staff id answers "mine". */
export async function handleQueryActions(
  callerEmail: string | undefined,
  data: unknown,
  opts: ListOptions = {},
): Promise<ListPage<ActionItem>> {
  const started = Date.now();
  const usage: Usage = { reads: 0 };
  const staff = await requireListAccess(callerEmail, usage);
  const input = readListInput<ActionFilters>(data);
  const nameMatches = readNameMatches(isRecord(data) ? data.nameMatches : undefined);

  const plan = planActionQuery(input.filters, {
    today: input.today,
    staffId: staff.id,
    nameMatches,
  });
  const page = await scanPage('actions', plan, input, opts.scanCap ?? LIST_SCAN_CAP, usage);
  const total = plan.exact ? await countWhere('actions', plan.where, usage) : undefined;

  logger.info('[crm] queryActions', {
    reads: usage.reads,
    ms: Date.now() - started,
    truncated: page.truncated,
    driver: input.filters.scope ? 'scope' : null,
  });
  return total === undefined ? page : { ...page, total };
}
