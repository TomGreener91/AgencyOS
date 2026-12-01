// Calls the `crmInsights` callable (functions/src/insights.ts), which counts the Insights activity
// figures on the server. A thin transport; useCrmInsights caches the result per request.
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import type { InsightsActivity, InsightsActivityInput } from '@/utils/insightsActivity';

const insightsCallable = httpsCallable<InsightsActivityInput, InsightsActivity>(
  functions,
  'crmInsights',
);

/** Reads the Insights activity figures for one set of filters and period. */
export const fetchInsightsActivity = async (
  input: InsightsActivityInput,
): Promise<InsightsActivity> => (await insightsCallable(input)).data;
