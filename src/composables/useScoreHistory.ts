import { ref, type MaybeRefOrGetter, toValue } from 'vue';
import { dataService } from '@/services/data.service';
import { useToastStore } from '@/stores/toast.store';
import type { ScoreSnapshot, ScoreSubject } from '@/types';
import { logger } from '@/utils/logger';

/**
 * Lazily loads and toggles the score history of a person or organisation.
 */
export const useScoreHistory = (
  subject: MaybeRefOrGetter<ScoreSubject>,
  subjectId: MaybeRefOrGetter<string>,
) => {
  const open = ref(false);
  const loading = ref(false);
  const history = ref<ScoreSnapshot[]>([]);

  const load = async (): Promise<void> => {
    loading.value = true;
    try {
      history.value = await dataService.getScores(toValue(subject), toValue(subjectId));
    } catch (err: unknown) {
      logger.error('Failed to load score history:', err);
      useToastStore().error('Unable to load score history.');
    } finally {
      loading.value = false;
    }
  };

  const toggle = (): void => {
    open.value = !open.value;
    if (open.value) void load();
  };

  const reloadIfOpen = (): void => {
    if (open.value) void load();
  };

  return { open, loading, history, toggle, reloadIfOpen };
};
