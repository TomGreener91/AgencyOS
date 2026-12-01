// Calls the `queryTouchpoints` and `queryActions` list callables (functions/src/lists.ts). The
// server plans and filters with the same shared helpers the browser uses, so this stays a thin
// transport; caching lives in the crmActivity store.
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import type { ActionItem, Engagement } from '@/types';
import type { ActionFilters } from '@/utils/actionFilters';
import type { ListCursor, ListPage } from '@/utils/queryPlan';
import type { TouchpointFilters } from '@/utils/touchpointFilters';

export type { ListCursor, ListPage } from '@/utils/queryPlan';

/** One Touchpoints list request: the page's filters, size, start cursor and today's date key. */
export type TouchpointsPageInput = {
  filters: Partial<TouchpointFilters>;
  pageSize: number;
  cursor?: ListCursor;
  today: string;
};

/** One Actions list request; `nameMatches` holds, per search word, the ids of matching people. */
export type ActionsPageInput = {
  filters: Partial<ActionFilters>;
  pageSize: number;
  cursor?: ListCursor;
  today: string;
  nameMatches?: string[][];
};

const touchpointsCallable = httpsCallable<TouchpointsPageInput, ListPage<Engagement>>(
  functions,
  'queryTouchpoints',
);
const actionsCallable = httpsCallable<ActionsPageInput, ListPage<ActionItem>>(
  functions,
  'queryActions',
);

/** Reads one page of the Touchpoints list from the server. */
export const queryTouchpointsPage = async (
  input: TouchpointsPageInput,
): Promise<ListPage<Engagement>> => (await touchpointsCallable(input)).data;

/** Reads one page of the Actions list from the server. */
export const queryActionsPage = async (input: ActionsPageInput): Promise<ListPage<ActionItem>> =>
  (await actionsCallable(input)).data;
