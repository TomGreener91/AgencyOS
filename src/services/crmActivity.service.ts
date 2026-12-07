// CRM activity (touchpoints and actions) read through the API: paged timelines, counts, single
// records and overdue lists. The API works each record's scope out from Postgres at read time, and
// answers the `mine` reads for the signed-in caller.
import { ApiRequestError, apiGet, apiSend } from '@/services/api.service';
import type { ActionItem, ActionUpdate, Touchpoint } from '@/types';
import type { TimelineCursor, TimelineSubject } from '@/utils/crmActivity';
import { formatDateKey } from '@/utils/date';

export type { TimelineCursor, TimelineSubject } from '@/utils/crmActivity';
export { INSIGHTS_OVERDUE_CAP, OWN_OVERDUE_CAP } from '@/utils/crmActivity';

/** Stops a poll started by a `listen` function. */
export type Unsubscribe = () => void;

const NOT_FOUND = 404;
/** How often the reminders poll re-reads overdue actions while the page stays open. */
const OWN_OVERDUE_POLL_MS = 5 * 60_000;

const subjectQuery = (subject: TimelineSubject): Record<string, string> =>
  subject.kind === 'person'
    ? { kind: 'person', id: subject.id }
    : { kind: 'unit', id: subject.id, includeSubUnits: String(subject.includeSubUnits) };

const scopeQuery = (scope: { unitId: string; includeSubUnits: boolean }) => ({
  unitId: scope.unitId,
  includeSubUnits: String(scope.includeSubUnits),
});

/** Reads one record, or `undefined` when the API says it no longer exists. */
const orUndefined = async <T>(read: Promise<T>): Promise<T | undefined> => {
  try {
    return await read;
  } catch (err: unknown) {
    if (err instanceof ApiRequestError && err.status === NOT_FOUND) return undefined;
    throw err;
  }
};

/** Reads one page of a subject's touchpoints, newest first, plus the cursor for the next page. */
export const fetchTimelinePage = async (
  subject: TimelineSubject,
  opts: { pageSize: number; after?: TimelineCursor },
): Promise<{ items: Touchpoint[]; next?: TimelineCursor }> => {
  const page = await apiGet<{ items: Touchpoint[]; next?: TimelineCursor }>(
    '/crm/activity/timeline',
    {
      ...subjectQuery(subject),
      pageSize: opts.pageSize,
      afterDate: opts.after?.date,
      afterId: opts.after?.id,
    },
  );
  return page.next ? { items: page.items, next: page.next } : { items: page.items };
};

/** Counts a subject's touchpoints, optionally only those dated within `range` (inclusive). */
export const countTimeline = async (
  subject: TimelineSubject,
  range?: { from: string; to: string },
): Promise<number> => {
  const { count } = await apiGet<{ count: number }>('/crm/activity/timeline/count', {
    ...subjectQuery(subject),
    from: range?.from,
    to: range?.to,
  });
  return count;
};

/** Reads one touchpoint, or `undefined` when it doesn't exist. */
export const fetchTouchpoint = async (id: string): Promise<Touchpoint | undefined> =>
  (
    await orUndefined(
      apiGet<{ touchpoint: Touchpoint }>(`/crm/activity/touchpoints/${encodeURIComponent(id)}`),
    )
  )?.touchpoint;

/** Reads one action, or `undefined` when it doesn't exist. */
export const fetchAction = async (id: string): Promise<ActionItem | undefined> =>
  (
    await orUndefined(
      apiGet<{ action: ActionItem }>(`/crm/activity/actions/${encodeURIComponent(id)}`),
    )
  )?.action;

/** Most touchpoint ids sent in one request; the API refuses more. */
const TOUCHPOINT_ID_CHUNK = 500;

/** Reads every action linked to the given touchpoints, in requests of up to 500 ids. */
export const fetchActionsForTouchpoints = async (ids: readonly string[]): Promise<ActionItem[]> => {
  const unique = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += TOUCHPOINT_ID_CHUNK) {
    chunks.push(unique.slice(i, i + TOUCHPOINT_ID_CHUNK));
  }
  const replies = await Promise.all(
    chunks.map((chunk) =>
      apiGet<{ actions: ActionItem[] }>('/crm/activity/actions', {
        touchpointIds: chunk.join(','),
      }),
    ),
  );
  return replies.flatMap((reply) => reply.actions);
};

/** Counts the open actions due before `today` within a unit (and its sub-units when asked). */
export const countOpenOverdueActions = async (
  scope: { unitId: string; includeSubUnits: boolean },
  today: string,
): Promise<number> => {
  const { count } = await apiGet<{ count: number }>('/crm/activity/overdue/count', {
    ...scopeQuery(scope),
    today,
  });
  return count;
};

/**
 * Reads the open actions due before `today`, earliest first, within a unit when given: one more than
 * the Insights cap, so the caller can tell the list was cut, plus a count of them all.
 */
export const fetchOverdueActions = (
  today: string,
  scope?: { unitId: string; includeSubUnits: boolean },
): Promise<{ items: ActionItem[]; total: number }> =>
  apiGet<{ items: ActionItem[]; total: number }>('/crm/activity/overdue', {
    today,
    ...(scope ? scopeQuery(scope) : {}),
  });

/** Counts the touchpoints that answer a custom field, and those holding several values for it. */
export const countFieldUsage = (
  fieldId: string,
): Promise<{ records: number; multiValued: number }> =>
  apiGet<{ records: number; multiValued: number }>(
    `/crm/activity/field-usage/${encodeURIComponent(fieldId)}`,
  );

/**
 * Polls the signed-in staff member's open actions due before `today`, earliest first: now, every
 * five minutes and whenever the window regains focus. The API answers for the caller, so `staffId`
 * only says whose reminders the caller expects. Stops on unsubscribe, dropping any reply in flight.
 */
export const listenOwnOverdueActions = (
  _staffId: string,
  today: string,
  onChange: (actions: ActionItem[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe => {
  let active = true;
  const read = (): void => {
    apiGet<{ actions: ActionItem[] }>('/crm/activity/mine/overdue', { today }).then(
      ({ actions }) => {
        if (active) onChange(actions);
      },
      (err: unknown) => {
        if (active) onError(err);
      },
    );
  };
  const readWhenVisible = (): void => {
    if (document.visibilityState === 'visible') read();
  };

  read();
  const timer = setInterval(read, OWN_OVERDUE_POLL_MS);
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';
  if (hasWindow) window.addEventListener('focus', read);
  if (hasDocument) document.addEventListener('visibilitychange', readWhenVisible);

  return () => {
    active = false;
    clearInterval(timer);
    if (hasWindow) window.removeEventListener('focus', read);
    if (hasDocument) document.removeEventListener('visibilitychange', readWhenVisible);
  };
};

/** Counts one staff member's open actions, for the Actions page's "My actions" badge. */
export const countOwnOpenActions = async (_staffId: string): Promise<number> => {
  const { open } = await apiGet<{ open: number; overdue: number }>('/crm/activity/mine/counts', {
    today: formatDateKey(new Date()),
  });
  return open;
};

/** Counts one staff member's open actions due before `today`. */
export const countOwnOverdueActions = async (_staffId: string, today: string): Promise<number> => {
  const { overdue } = await apiGet<{ open: number; overdue: number }>('/crm/activity/mine/counts', {
    today,
  });
  return overdue;
};

/** Reads an action's history, oldest first. */
export const fetchActionUpdates = async (actionId: string): Promise<ActionUpdate[]> =>
  (
    await apiGet<{ updates: ActionUpdate[] }>(
      `/crm/activity/actions/${encodeURIComponent(actionId)}/updates`,
    )
  ).updates;

/** Adds the caller's note to an action's history and returns the whole history. */
export const postActionUpdate = async (actionId: string, body: string): Promise<ActionUpdate[]> =>
  (
    await apiSend<{ updates: ActionUpdate[] }>(
      'POST',
      `/crm/activity/actions/${encodeURIComponent(actionId)}/updates`,
      { body },
    )
  ).updates;
