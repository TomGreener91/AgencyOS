import { useConfigListsStore } from '@/stores/configLists.store';
import {
  customFieldListKey,
  NO_VALUE,
  parseFieldFilters,
  serializeFieldFilters,
} from '@/utils/customFields';
import type { FilterChip } from '@/utils/filters';

/**
 * Turns a URL-encoded custom field filter into removable chips, and removes one value from it.
 */
export const useFieldFilterChips = () => {
  const configLists = useConfigListsStore();

  /** One chip per chosen value, labelled "Field: Value". */
  const chipsFor = (raw: string | undefined): FilterChip[] =>
    Object.entries(parseFieldFilters(raw)).flatMap(([fieldId, values]) => {
      const field = configLists.customFields.find((f) => f.id === fieldId);
      const names = configLists.lookup(customFieldListKey(fieldId));
      return values.map((value) => ({
        id: `fields:${fieldId}:${value}`,
        key: 'fields',
        value: `${fieldId}:${value}`,
        label: `${field?.name ?? fieldId}: ${value === NO_VALUE ? 'Not set' : (names.get(value)?.name ?? value)}`,
      }));
    });

  /** The filter value left after removing one chip's value. */
  const without = (raw: string | undefined, chipValue: string): string | undefined => {
    const [fieldId, value] = chipValue.split(':');
    const filters = parseFieldFilters(raw);
    if (fieldId) filters[fieldId] = (filters[fieldId] ?? []).filter((v) => v !== value);
    return serializeFieldFilters(filters);
  };

  return { chipsFor, without };
};
