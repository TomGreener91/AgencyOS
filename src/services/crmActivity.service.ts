// Direct Firestore reads of CRM activity (touchpoints and actions): paged timelines, counts and
// single records. Each query filters on a trigger-owned scope field (`scopeIds`, `unitIds`) or a
// person, is capped by a limit, an id chunk or `count()`, and has an entry in firestore.indexes.json.
import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentSnapshot,
  type QueryConstraint,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { ActionItem, Engagement } from '@/types';

/** Whose touchpoints a timeline shows: one person, or a unit with or without its sub-units. */
export type TimelineSubject =
  { kind: 'person'; id: string } | { kind: 'unit'; id: string; includeSubUnits: boolean };

/** Where the next timeline page starts: the last row's date and document id. */
export type TimelineCursor = { date: string; id: string };

const ACTION_ID_CHUNK = 30;
/** Most overdue actions one person's reminders listen to. */
export const OWN_OVERDUE_CAP = 200;

const withId = <T>(snap: DocumentSnapshot): T => ({ ...snap.data(), id: snap.id }) as T;

const subjectFilter = (subject: TimelineSubject): QueryConstraint => {
  if (subject.kind === 'person') return where('stakeholderIds', 'array-contains', subject.id);
  return where(subject.includeSubUnits ? 'scopeIds' : 'unitIds', 'array-contains', subject.id);
};

/** Reads one page of a subject's touchpoints, newest first, plus the cursor for the next page. */
export const fetchTimelinePage = async (
  subject: TimelineSubject,
  opts: { pageSize: number; after?: TimelineCursor },
): Promise<{ items: Engagement[]; next?: TimelineCursor }> => {
  const snap = await getDocs(
    query(
      collection(db, 'engagements'),
      subjectFilter(subject),
      orderBy('date', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(opts.after ? [startAfter(opts.after.date, opts.after.id)] : []),
      limit(opts.pageSize + 1),
    ),
  );
  const rows = snap.docs.map((d) => withId<Engagement>(d));
  const items = rows.slice(0, opts.pageSize);
  const last = items[items.length - 1];
  const next = rows.length > opts.pageSize && last ? { date: last.date, id: last.id } : undefined;
  return { items, next };
};

/** Counts a subject's touchpoints, optionally only those dated within `range` (inclusive). */
export const countTimeline = async (
  subject: TimelineSubject,
  range?: { from: string; to: string },
): Promise<number> => {
  const bounds = range ? [where('date', '>=', range.from), where('date', '<=', range.to)] : [];
  const snap = await getCountFromServer(
    query(collection(db, 'engagements'), subjectFilter(subject), ...bounds),
  );
  return snap.data().count;
};

/** Reads one touchpoint, or `undefined` when it doesn't exist. */
export const fetchTouchpoint = async (id: string): Promise<Engagement | undefined> => {
  const snap = await getDoc(doc(db, 'engagements', id));
  return snap.exists() ? withId<Engagement>(snap) : undefined;
};

/** Reads one action, or `undefined` when it doesn't exist. */
export const fetchAction = async (id: string): Promise<ActionItem | undefined> => {
  const snap = await getDoc(doc(db, 'actions', id));
  return snap.exists() ? withId<ActionItem>(snap) : undefined;
};

/** Reads every action linked to the given touchpoints, 30 touchpoint ids per query. */
export const fetchActionsForTouchpoints = async (ids: readonly string[]): Promise<ActionItem[]> => {
  const unique = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += ACTION_ID_CHUNK) {
    chunks.push(unique.slice(i, i + ACTION_ID_CHUNK));
  }
  const snaps = await Promise.all(
    chunks.map((chunk) =>
      getDocs(query(collection(db, 'actions'), where('touchpointId', 'in', chunk))),
    ),
  );
  return snaps.flatMap((snap) => snap.docs.map((d) => withId<ActionItem>(d)));
};

/** Counts the open actions due before `today` within a unit (and its sub-units when asked). */
export const countOpenOverdueActions = async (
  scope: { unitId: string; includeSubUnits: boolean },
  today: string,
): Promise<number> => {
  const snap = await getCountFromServer(
    query(
      collection(db, 'actions'),
      where(scope.includeSubUnits ? 'scopeIds' : 'unitIds', 'array-contains', scope.unitId),
      where('open', '==', true),
      where('dueDate', '<', today),
    ),
  );
  return snap.data().count;
};

/** Most overdue actions the Insights list shows. */
export const INSIGHTS_OVERDUE_CAP = 100;

/**
 * Reads the open actions due before `today`, earliest first, within a unit when given: one more than
 * the Insights cap, so the caller can tell the list was cut, plus a `count()` of them all.
 */
export const fetchOverdueActions = async (
  today: string,
  scope?: { unitId: string; includeSubUnits: boolean },
): Promise<{ items: ActionItem[]; total: number }> => {
  const filters = [
    ...(scope
      ? [where(scope.includeSubUnits ? 'scopeIds' : 'unitIds', 'array-contains', scope.unitId)]
      : []),
    where('open', '==', true),
    where('dueDate', '<', today),
  ];
  const [snap, count] = await Promise.all([
    getDocs(
      query(
        collection(db, 'actions'),
        ...filters,
        orderBy('dueDate'),
        limit(INSIGHTS_OVERDUE_CAP + 1),
      ),
    ),
    getCountFromServer(query(collection(db, 'actions'), ...filters)),
  ]);
  return { items: snap.docs.map((d) => withId<ActionItem>(d)), total: count.data().count };
};

/** Counts the touchpoints that answer a custom field, and those holding several values for it. */
export const countFieldUsage = async (
  fieldId: string,
): Promise<{ records: number; multiValued: number }> => {
  const [answered, multi] = await Promise.all([
    getCountFromServer(
      query(collection(db, 'engagements'), where('answeredFieldIds', 'array-contains', fieldId)),
    ),
    getCountFromServer(
      query(collection(db, 'engagements'), where('multiValuedFieldIds', 'array-contains', fieldId)),
    ),
  ]);
  return { records: answered.data().count, multiValued: multi.data().count };
};

/** Listens to one staff member's open actions due before `today`, earliest first. */
export const listenOwnOverdueActions = (
  staffId: string,
  today: string,
  onChange: (actions: ActionItem[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe =>
  onSnapshot(
    query(
      collection(db, 'actions'),
      where('ownerId', '==', staffId),
      where('open', '==', true),
      where('dueDate', '<', today),
      orderBy('dueDate'),
      limit(OWN_OVERDUE_CAP),
    ),
    (snap) => onChange(snap.docs.map((d) => withId<ActionItem>(d))),
    onError,
  );

/** Counts one staff member's open actions, for the Actions page's "My actions" badge. */
export const countOwnOpenActions = async (staffId: string): Promise<number> => {
  const snap = await getCountFromServer(
    query(collection(db, 'actions'), where('ownerId', '==', staffId), where('open', '==', true)),
  );
  return snap.data().count;
};

/** Counts one staff member's open actions due before `today`. */
export const countOwnOverdueActions = async (staffId: string, today: string): Promise<number> => {
  const snap = await getCountFromServer(
    query(
      collection(db, 'actions'),
      where('ownerId', '==', staffId),
      where('open', '==', true),
      where('dueDate', '<', today),
    ),
  );
  return snap.data().count;
};
