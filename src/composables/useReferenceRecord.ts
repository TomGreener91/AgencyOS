import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { getReferenceRecord } from '@/services/referenceSync.service';
import type { ReferenceCollection } from '@/utils/crmDerived';
import { logger } from '@/utils/logger';

/**
 * Resolves one reference record, fetching it directly while the synced store hasn't loaded so a linked page shows at once.
 * Once the store has loaded it alone decides, so a missing or deleted record reads as not found.
 */
export const useReferenceRecord = <T extends { id: string }>(
  name: ReferenceCollection,
  id: Ref<string>,
  fromStore: () => T | undefined,
  storeLoaded: () => boolean,
): { record: ComputedRef<T | undefined> } => {
  const fetched = ref<T>();
  const fetchedFor = ref('');
  let requestedId = '';

  watch(
    [id, storeLoaded],
    ([currentId, loaded]) => {
      if (loaded || !currentId || requestedId === currentId) return;
      requestedId = currentId;
      fetched.value = undefined;
      fetchedFor.value = '';
      void getReferenceRecord<T>(name, currentId)
        .then((found) => {
          if (requestedId !== currentId) return;
          fetched.value = found;
          fetchedFor.value = currentId;
        })
        .catch((err: unknown) => {
          logger.warn(`[crm] ${name}/${currentId} direct fetch failed`, err);
        });
    },
    { immediate: true },
  );

  const record = computed<T | undefined>(() => {
    const stored = fromStore();
    if (stored || storeLoaded()) return stored;
    return fetchedFor.value === id.value ? fetched.value : undefined;
  });

  return { record };
};
