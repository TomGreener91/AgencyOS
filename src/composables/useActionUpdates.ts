// Loads an action's history for its read view and adds notes to it; reloads when the action is
// completed or reopened, since the server logs those events itself.
import { ref, watch, type Ref } from 'vue';
import { fetchActionUpdates, postActionUpdate } from '@/services/crmActivity.service';
import { useToastStore } from '@/stores/toast.store';
import type { ActionItem, ActionUpdate } from '@/types';
import { logger } from '@/utils/logger';

/**
 * Serves one action's history (oldest first) and a way to add a note to it.
 */
export const useActionUpdates = (action: Ref<ActionItem | null | undefined>) => {
  const toast = useToastStore();
  const updates = ref<ActionUpdate[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const saving = ref(false);
  let request = 0;

  const load = async (actionId: string): Promise<void> => {
    const ticket = (request += 1);
    loading.value = true;
    error.value = null;
    try {
      const found = await fetchActionUpdates(actionId);
      if (ticket === request) updates.value = found;
    } catch (err: unknown) {
      if (ticket !== request) return;
      logger.error('[crm] action updates load failed', err);
      error.value = 'Unable to load the updates.';
    } finally {
      if (ticket === request) loading.value = false;
    }
  };

  watch(
    () => [action.value?.id, action.value?.completedAt] as const,
    ([id]) => {
      updates.value = id === updates.value[0]?.actionId ? updates.value : [];
      if (id) void load(id);
    },
    { immediate: true },
  );

  /** Adds the signed-in user's note; resolves true once saved. */
  const add = async (body: string): Promise<boolean> => {
    const id = action.value?.id;
    if (!id || !body.trim()) return false;
    saving.value = true;
    try {
      updates.value = await postActionUpdate(id, body.trim());
      return true;
    } catch (err: unknown) {
      logger.error('[crm] action update save failed', err);
      toast.error('Unable to add the update.');
      return false;
    } finally {
      saving.value = false;
    }
  };

  return { updates, loading, error, saving, add };
};
