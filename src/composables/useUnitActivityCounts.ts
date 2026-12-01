// Counts a unit's touchpoints in a period and its overdue open actions with server `count()`s
// through the activity store, so the organisation page never needs the activity arrays. The counts
// are cached against the unit subtree's `syncAt` version and refetched after this browser's saves.
import { storeToRefs } from 'pinia';
import { computed, ref, watch, type Ref } from 'vue';
import { useTimelineVersion } from '@/composables/useTimeline';
import type { TimelineSubject } from '@/services/crmActivity.service';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import { formatDateKey, resolveDateRange, type DateRangeValue } from '@/utils/date';
import { logger } from '@/utils/logger';
import type { RollupActivity } from '@/utils/orgRollups';

/**
 * Loads the period touchpoint count and overdue action count for a unit; `activity` is undefined until loaded.
 */
export const useUnitActivityCounts = (
  unitId: Ref<string>,
  includeSubUnits: Ref<boolean>,
  dateRange: Ref<DateRangeValue>,
) => {
  const store = useCrmActivityStore();
  const { revision } = storeToRefs(store);
  const subject = computed<TimelineSubject>(() => ({
    kind: 'unit',
    id: unitId.value,
    includeSubUnits: includeSubUnits.value,
  }));
  const version = useTimelineVersion(subject);
  const activity = ref<RollupActivity>();
  let request = 0;

  const load = async (): Promise<void> => {
    const ticket = (request += 1);
    const now = new Date();
    const { start, end } = resolveDateRange(dateRange.value, now);
    const range = { from: formatDateKey(start), to: formatDateKey(end) };
    const scope = { unitId: unitId.value, includeSubUnits: includeSubUnits.value };
    try {
      const [touchpointsInPeriod, overdueNextSteps] = await Promise.all([
        store.timelineCount(subject.value, range, version.value),
        store.overdueActionCount(scope, formatDateKey(now), version.value),
      ]);
      if (ticket === request) activity.value = { touchpointsInPeriod, overdueNextSteps };
    } catch (err: unknown) {
      logger.error('[crm] organisation activity counts failed', err);
      if (ticket === request) useToastStore().error('Unable to count organisation activity.');
    }
  };

  watch(
    [unitId, includeSubUnits, () => JSON.stringify(dateRange.value), version, revision],
    () => void load(),
    { immediate: true },
  );

  return { activity };
};
