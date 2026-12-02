import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import { dataService } from '@/services/data.service';
import type { Organisation, Person } from '@/types';
import { logger } from '@/utils/logger';

type ReferenceRecords = { organisations: Organisation; people: Person };

const fetchRecord = async <Name extends keyof ReferenceRecords>(
  name: Name,
  id: string,
): Promise<ReferenceRecords[Name] | undefined> => {
  const found =
    name === 'organisations'
      ? await dataService.getOrganisationById(id)
      : (await dataService.getPeople([id]))[0];
  return found as ReferenceRecords[Name] | undefined;
};

/**
 * Resolves one reference record, fetching it directly while the synced store hasn't loaded so a linked page shows at once.
 * Once the store has loaded it alone decides, so a missing or deleted record reads as not found.
 */
export const useReferenceRecord = <Name extends keyof ReferenceRecords>(
  name: Name,
  id: Ref<string>,
  fromStore: () => ReferenceRecords[Name] | undefined,
  storeLoaded: () => boolean,
): { record: ComputedRef<ReferenceRecords[Name] | undefined> } => {
  type T = ReferenceRecords[Name];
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
      void fetchRecord(name, currentId)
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
