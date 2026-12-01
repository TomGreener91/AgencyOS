// Reads one touchpoint or action by id through the activity store (cache first, then Firestore),
// re-reading after this browser's saves so an open view or form shows the saved copy.
import { storeToRefs } from 'pinia';
import { ref, shallowRef, watch, type Ref } from 'vue';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import type { ActionItem, Engagement } from '@/types';
import { logger } from '@/utils/logger';

const useActivityRecord = <T extends { id: string }>(
  id: Ref<string | null | undefined>,
  read: (id: string) => Promise<T | undefined>,
  failure: string,
) => {
  const { revision } = storeToRefs(useCrmActivityStore());
  const record = shallowRef<T | undefined>();
  const loading = ref(false);
  let request = 0;

  const load = async (): Promise<void> => {
    const ticket = (request += 1);
    const current = id.value;
    if (!current) {
      record.value = undefined;
      loading.value = false;
      return;
    }
    if (record.value?.id !== current) record.value = undefined;
    loading.value = true;
    try {
      const found = await read(current);
      if (ticket === request) record.value = found;
    } catch (err: unknown) {
      logger.error(`[crm] ${failure}`, err);
      if (ticket === request) {
        record.value = undefined;
        useToastStore().error(failure);
      }
    } finally {
      if (ticket === request) loading.value = false;
    }
  };

  watch([id, revision], () => void load(), { immediate: true });
  return { record, loading };
};

/** Loads the touchpoint with the given id; `record` is `undefined` while loading or when missing. */
export const useActivityTouchpoint = (id: Ref<string | null | undefined>) => {
  const activity = useCrmActivityStore();
  return useActivityRecord<Engagement>(
    id,
    (touchpointId) => activity.touchpoint(touchpointId),
    'Unable to load the touchpoint.',
  );
};

/** Loads the action with the given id; `record` is `undefined` while loading or when missing. */
export const useActivityAction = (id: Ref<string | null | undefined>) => {
  const activity = useCrmActivityStore();
  return useActivityRecord<ActionItem>(
    id,
    (actionId) => activity.action(actionId),
    'Unable to load the action.',
  );
};
