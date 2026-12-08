// Counts a person's touchpoints in a period with a server `count()` through the activity store,
// cached and refetched after this browser's saves, like the organisation page's counts.
import { storeToRefs } from 'pinia';
import { ref, watch, type Ref } from 'vue';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import { formatDateKey, resolveDateRange, type DateRangeValue } from '@/utils/date';
import { logger } from '@/utils/logger';

/**
 * Loads how many touchpoints a person had in the period; `touchpointsInPeriod` is undefined until loaded.
 */
export const usePersonActivityCount = (personId: Ref<string>, dateRange: Ref<DateRangeValue>) => {
  const store = useCrmActivityStore();
  const { revision } = storeToRefs(store);
  const touchpointsInPeriod = ref<number>();
  let request = 0;

  const load = async (): Promise<void> => {
    const ticket = (request += 1);
    const { start, end } = resolveDateRange(dateRange.value, new Date());
    try {
      const count = await store.timelineCount(
        { kind: 'person', id: personId.value },
        { from: formatDateKey(start), to: formatDateKey(end) },
      );
      if (ticket === request) touchpointsInPeriod.value = count;
    } catch (err: unknown) {
      logger.error('[crm] person activity count failed', err);
      if (ticket === request) useToastStore().error('Unable to count touchpoints for this person.');
    }
  };

  watch([personId, () => JSON.stringify(dateRange.value), revision], () => void load(), {
    immediate: true,
  });

  return { touchpointsInPeriod };
};
