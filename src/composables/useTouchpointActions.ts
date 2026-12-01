// Loads the actions of the touchpoints a view shows in one batched `actionsFor` call through the
// activity store, and reloads them after this browser's saves (the store's revision).
import { storeToRefs } from 'pinia';
import { computed, ref, watch, type Ref } from 'vue';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import type { ActionItem } from '@/types';
import { logger } from '@/utils/logger';

/**
 * Returns the actions of the given touchpoints, grouped by touchpoint, loading them in one batch.
 */
export const useTouchpointActions = (touchpointIds: Ref<readonly string[]>) => {
  const activity = useCrmActivityStore();
  const { revision } = storeToRefs(activity);
  const actions = ref<ActionItem[]>([]);
  const loading = ref(false);
  let request = 0;

  const load = async (): Promise<void> => {
    const ticket = (request += 1);
    if (touchpointIds.value.length === 0) {
      actions.value = [];
      return;
    }
    loading.value = true;
    try {
      const loaded = await activity.actionsFor(touchpointIds.value);
      if (ticket === request) actions.value = loaded;
    } catch (err: unknown) {
      logger.error('[crm] actions load failed', err);
      if (ticket === request) useToastStore().error('Unable to load actions.');
    } finally {
      if (ticket === request) loading.value = false;
    }
  };

  watch([() => touchpointIds.value.join(','), revision], () => void load(), { immediate: true });

  const byTouchpoint = computed(() => {
    const grouped = new Map<string, ActionItem[]>();
    for (const action of actions.value) {
      if (!action.touchpointId) continue;
      grouped.set(action.touchpointId, [...(grouped.get(action.touchpointId) ?? []), action]);
    }
    return grouped;
  });

  /** The loaded actions of one touchpoint, by due date. */
  const actionsOf = (touchpointId: string): ActionItem[] =>
    byTouchpoint.value.get(touchpointId) ?? [];

  return { actionsOf, loading };
};
