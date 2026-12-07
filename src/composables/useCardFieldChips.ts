import { storeToRefs } from 'pinia';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import type { CustomFieldValues, TaggableEntity } from '@/types';
import { customFieldListKey, resolveFieldValues } from '@/utils/customFields';
import { type CardChip, initialsCode, itemShortCode } from '@/utils/tags';

/**
 * Turns a record's "Show on cards" custom-field answers into compact chips (short code, else icon, else initials).
 */
export const useCardFieldChips = (entity: TaggableEntity) => {
  const configLists = useConfigListsStore();
  const { orgIndex } = storeToRefs(useCrmStore());

  return (values: CustomFieldValues | undefined, unitId?: string): CardChip[] =>
    configLists
      .fieldsForEntity(entity)
      .filter((field) => field.showOnCards)
      .flatMap((field) => {
        const own = values?.[field.id] ?? [];
        const ids =
          own.length || !unitId ? own : resolveFieldValues(unitId, field, orgIndex.value).values;
        const options = configLists.lookup(customFieldListKey(field.id));
        return ids.map((id): CardChip => {
          const option = options.get(id);
          const name = option?.name ?? id;
          const code = option ? itemShortCode(option) : undefined;
          const label = `${field.name}: ${name}`;
          return {
            id: `${field.id}:${id}`,
            name: label,
            title: label,
            color: option?.color,
            icon: code ? undefined : option?.icon,
            code: code ?? (option?.icon ? undefined : initialsCode(name)),
          };
        });
      });
};
