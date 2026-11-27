import { computed, type ComputedRef } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import type { TagContext } from '@/utils/tags';

/**
 * Exposes the current tag and tag-group lookups for tag utilities and components.
 */
export const useTagContext = (): ComputedRef<TagContext> => {
  const store = useConfigListsStore();
  void store.ensureLoaded();
  return computed(() => ({ tags: store.lookup('tags'), groups: store.lookup('tagGroups') }));
};
