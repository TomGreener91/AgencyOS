// Searches touchpoints on the server as the user types, a few at a time, for pickers that link a
// record to a touchpoint; it never loads the whole list.
import { ref, watch } from 'vue';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import type { Touchpoint } from '@/types';
import { formatDateKey } from '@/utils/date';
import { logger } from '@/utils/logger';

const RESULT_COUNT = 8;
const DEBOUNCE_MS = 250;

/**
 * Serves the newest touchpoints matching the typed words (subject, notes, people), debounced.
 */
export const useTouchpointSearch = () => {
  const activity = useCrmActivityStore();
  const query = ref('');
  const results = ref<Touchpoint[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request = 0;

  const search = async (q: string): Promise<void> => {
    const ticket = (request += 1);
    loading.value = true;
    error.value = null;
    try {
      const page = await activity.touchpointsPage({
        filters: q ? { q } : {},
        pageSize: RESULT_COUNT,
        today: formatDateKey(new Date()),
      });
      if (ticket === request) results.value = page.items;
    } catch (err: unknown) {
      if (ticket !== request) return;
      logger.error('[crm] touchpoint search failed', err);
      error.value = 'Unable to search touchpoints.';
    } finally {
      if (ticket === request) loading.value = false;
    }
  };

  watch(query, (q) => {
    clearTimeout(timer);
    timer = setTimeout(() => void search(q.trim()), DEBOUNCE_MS);
  });

  /** Loads the newest touchpoints, for when the picker opens with nothing typed yet. */
  const start = (): void => {
    if (!results.value.length && !loading.value) void search(query.value.trim());
  };

  const stop = (): void => clearTimeout(timer);

  return { query, results, loading, error, start, stop };
};
