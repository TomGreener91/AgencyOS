// Reads the Insights activity figures from the API (`POST /crm/insights/activity`), which counts them
// in Postgres. A thin transport; useInsightsActivity caches the result per request.
import { apiSend } from '@/services/api.service';
import type { InsightsActivity, InsightsActivityInput } from '@/utils/insightsActivity';

/** Reads the Insights activity figures for one set of filters and period. */
export const fetchInsightsActivity = (input: InsightsActivityInput): Promise<InsightsActivity> =>
  apiSend<InsightsActivity>('POST', '/crm/insights/activity', input);
