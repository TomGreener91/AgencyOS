import { storeToRefs } from 'pinia';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import type { CustomFieldValues, TaggableEntity } from '@/types';
import { customFieldListKey, resolveFieldValues } from '@/utils/customFields';

/**
 * A record's custom field answers as display rows, falling back to its unit's inherited answer.
 */
export const useCustomFieldRows = (
  entity: TaggableEntity,
  values: MaybeRefOrGetter<CustomFieldValues | undefined>,
  unitId: MaybeRefOrGetter<string | undefined>,
) => {
  const configLists = useConfigListsStore();
  const { orgIndex } = storeToRefs(useCrmStore());

  return computed(() =>
    configLists.fieldsForEntity(entity).map((field) => {
      const own = toValue(values)?.[field.id] ?? [];
      const unit = toValue(unitId);
      const resolved =
        !own.length && unit ? resolveFieldValues(unit, field, orgIndex.value) : { values: own };
      const names = configLists.lookup(customFieldListKey(field.id));
      return {
        id: field.id,
        name: field.name,
        value: resolved.values.map((v) => names.get(v)?.name ?? v).join(', '),
        inherited: Boolean(resolved.inheritedFromId),
      };
    }),
  );
};
