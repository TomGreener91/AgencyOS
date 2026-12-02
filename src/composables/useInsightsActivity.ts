// Loads the Insights activity figures from the API (counted in Postgres) and the overdue list from a
// direct query, so the Insights page never reads the activity arrays. Results are cached per request
// for five minutes and dropped when this browser saves (the crmActivity store's revision).
import { storeToRefs } from 'pinia';
import { ref, watch, type Ref } from 'vue';
import { fetchOverdueActions } from '@/services/crmActivity.service';
import { fetchInsightsActivity } from '@/services/crmInsights.service';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import type { ActionItem } from '@/types';
import { createActivityCache } from '@/utils/activityCache';
import type { InsightsActivity, InsightsActivityInput } from '@/utils/insightsActivity';
import { logger } from '@/utils/logger';

type OverdueRead = { items: ActionItem[]; total: number };

const activityCache = createActivityCache<InsightsActivity>();
const overdueCache = createActivityCache<OverdueRead>();

/**
 * Keeps the activity figures and overdue actions for the current request; both stay undefined
 * until loaded, and a failed read shows a toast.
 */
export const useInsightsActivity = (
  input: Ref<InsightsActivityInput | undefined>,
  overdueScope: Ref<{ today: string; scope?: InsightsActivityInput['scope'] } | undefined>,
) => {
  const { revision } = storeToRefs(useCrmActivityStore());
  const activity = ref<InsightsActivity>();
  const overdue = ref<OverdueRead>();
  let activityTicket = 0;
  let overdueTicket = 0;

  const loadActivity = async (): Promise<void> => {
    const request = input.value;
    if (!request) return;
    const ticket = (activityTicket += 1);
    const key = JSON.stringify(request);
    const cached = activityCache.get(key, revision.value);
    if (cached) {
      activity.value = cached;
      return;
    }
    try {
      const result = await fetchInsightsActivity(request);
      activityCache.set(key, result, revision.value);
      if (ticket !== activityTicket) return;
      activity.value = result;
      if (result.truncated) {
        useToastStore().warning(
          'These figures are partial. Narrow the filters or dates to see them all.',
        );
      }
    } catch (err: unknown) {
      logger.error('[crm] insights activity failed', err);
      if (ticket === activityTicket) useToastStore().error('Unable to load Insights activity.');
    }
  };

  const loadOverdue = async (): Promise<void> => {
    const request = overdueScope.value;
    if (!request) return;
    const ticket = (overdueTicket += 1);
    const key = JSON.stringify(request);
    const cached = overdueCache.get(key, revision.value);
    if (cached) {
      overdue.value = cached;
      return;
    }
    try {
      const result = await fetchOverdueActions(request.today, request.scope);
      overdueCache.set(key, result, revision.value);
      if (ticket === overdueTicket) overdue.value = result;
    } catch (err: unknown) {
      logger.error('[crm] insights overdue actions failed', err);
      if (ticket === overdueTicket) useToastStore().error('Unable to load overdue actions.');
    }
  };

  watch([() => JSON.stringify(input.value), revision], () => void loadActivity(), {
    immediate: true,
  });
  watch([() => JSON.stringify(overdueScope.value), revision], () => void loadOverdue(), {
    immediate: true,
  });

  return { activity, overdue };
};
