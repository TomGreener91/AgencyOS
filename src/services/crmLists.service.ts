// Reads the Touchpoints and Actions lists from the API (`POST /crm/lists/*`), which filters, sorts
// and pages them in Postgres, so this stays a thin transport; caching lives in the crmActivity store.
import { apiSend } from '@/services/api.service';
import type { ActionItem, Touchpoint } from '@/types';
import type { ActionsPageInput, ListPage, TouchpointsPageInput } from '@/utils/queryPlan';

export type {
  ActionsPageInput,
  ListCursor,
  ListPage,
  TouchpointsPageInput,
} from '@/utils/queryPlan';

/** Reads one page of the Touchpoints list from the server. */
export const queryTouchpointsPage = (input: TouchpointsPageInput): Promise<ListPage<Touchpoint>> =>
  apiSend<ListPage<Touchpoint>>('POST', '/crm/lists/touchpoints', input);

/** Reads one page of the Actions list from the server; "mine" means the signed-in caller. */
export const queryActionsPage = (input: ActionsPageInput): Promise<ListPage<ActionItem>> =>
  apiSend<ListPage<ActionItem>>('POST', '/crm/lists/actions', input);
