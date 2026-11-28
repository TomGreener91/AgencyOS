import { computed, ref, type MaybeRefOrGetter, toValue } from 'vue';
import { CONFIG_LIST_KEYS, CONFIG_LISTS } from '@/config/configLists';
import { useConfigListEditor } from '@/composables/useConfigListEditor';
import { useConfigListsStore } from '@/stores/configLists.store';
import type {
  ConfigAttrValue,
  ConfigItem,
  ConfigListDefinition,
  ConfigListKey,
  CustomFieldDefinition,
} from '@/types/config';
import { customFieldListKey } from '@/utils/customFields';
import { readAttr } from '@/utils/configItems';

type RowGroup = { id: string; label: string; items: ConfigItem[] };

/**
 * Adds field selection (system and custom), parent grouping and summary badges on top of the generic list editor.
 */
export const useAdminConfigLists = (showArchived: MaybeRefOrGetter<boolean>) => {
  const store = useConfigListsStore();
  const selectedKey = ref<ConfigListKey>(CONFIG_LIST_KEYS[0]);
  const editor = useConfigListEditor(selectedKey);

  const visibleRows = computed(() =>
    editor.rows.value.filter((row) => toValue(showArchived) || !row.archived),
  );

  const parentOptions = computed<ConfigItem[]>(() => {
    const parent = editor.definition.value.parent;
    return parent ? store.items(parent.list, { includeArchived: true }) : [];
  });

  const groups = computed<RowGroup[]>(() => {
    if (!editor.definition.value.parent) {
      return [{ id: 'all', label: '', items: visibleRows.value }];
    }
    const grouped = parentOptions.value
      .map((parent) => ({
        id: parent.id,
        label: parent.archived ? `${parent.name} (archived)` : parent.name,
        items: visibleRows.value.filter((row) => row.parentId === parent.id),
      }))
      .filter((group) => group.items.length > 0 || !group.label.endsWith('(archived)'));
    const orphans = visibleRows.value.filter(
      (row) => !parentOptions.value.some((p) => p.id === row.parentId),
    );
    return orphans.length
      ? [...grouped, { id: 'none', label: 'Ungrouped', items: orphans }]
      : grouped;
  });

  const systemLists = computed<ConfigListDefinition[]>(() =>
    CONFIG_LIST_KEYS.map((key) => CONFIG_LISTS[key]),
  );
  const customFields = computed<CustomFieldDefinition[]>(() =>
    [...store.customFields]
      .filter((f) => toValue(showArchived) || !f.archived)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
  );
  const selectedField = computed(() =>
    store.customFields.find((f) => customFieldListKey(f.id) === selectedKey.value),
  );

  const detailsFor = (row: ConfigItem): string[] => {
    const def = editor.definition.value;
    const details: string[] = [];
    const category = def.categories?.find((c) => c.value === row.category);
    if (category) details.push(category.label);
    for (const attr of def.attrs) {
      const value = readAttr<ConfigAttrValue | undefined>(row, def, attr.key);
      if (attr.type === 'boolean' && value === true) details.push(attr.label);
      if (attr.type === 'select' && typeof value === 'string' && value !== attr.default) {
        details.push(
          `${attr.label}: ${attr.options?.find((o) => o.value === value)?.label ?? value}`,
        );
      }
      if (attr.type === 'multiselect' && Array.isArray(value)) {
        const labels = value.map(
          (v) => attr.options?.find((o) => o.value === v)?.label ?? String(v),
        );
        details.push(`${attr.label}: ${labels.join(', ') || 'none'}`);
      }
    }
    return details;
  };

  return {
    selectedKey,
    ...editor,
    groups,
    parentOptions,
    systemLists,
    customFields,
    selectedField,
    detailsFor,
  };
};
