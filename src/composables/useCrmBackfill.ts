import { onUnmounted, ref, type Ref } from 'vue';
import { startBackfill, watchJob } from '@/services/backgroundJobs.service';
import { useToastStore } from '@/stores/toast.store';
import type { BackgroundJob } from '@/utils/backgroundJobs';
import { logger } from '@/utils/logger';

const isPermissionDenied = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  'code' in err &&
  String(err.code).endsWith('permission-denied');

/** Starts a CRM rebuild and exposes the live job state, surfacing failures as toasts. */
export const useCrmBackfill = (): {
  job: Ref<BackgroundJob | null>;
  starting: Ref<boolean>;
  start: () => Promise<void>;
} => {
  const toastStore = useToastStore();
  const job = ref<BackgroundJob | null>(null);
  const starting = ref(false);
  let unsubscribe: (() => void) | null = null;

  const stopWatching = (): void => {
    unsubscribe?.();
    unsubscribe = null;
  };

  const start = async (): Promise<void> => {
    starting.value = true;
    try {
      const jobId = await startBackfill();
      stopWatching();
      job.value = null;
      unsubscribe = watchJob(
        jobId,
        (next) => {
          job.value = next;
        },
        (err) => {
          logger.error('Failed to watch CRM rebuild job:', err);
          toastStore.error('Lost connection to the rebuild progress. Refresh to check its status.');
        },
      );
    } catch (err: unknown) {
      logger.error('Failed to start CRM rebuild:', err);
      toastStore.error(
        isPermissionDenied(err)
          ? 'Only admins can rebuild CRM data.'
          : 'Unable to start the CRM rebuild. Please try again.',
      );
    } finally {
      starting.value = false;
    }
  };

  onUnmounted(stopWatching);

  return { job, starting, start };
};
