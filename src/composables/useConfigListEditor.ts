import { computed, ref, type Ref } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import type { ConfigItem, ConfigListKey } from '@/types/config';
import { findDuplicateByName, nextOrder } from '@/utils/configItems';
import { createEntityId } from '@/utils/id';

/**
 * Drives the generic admin editor for one config list: rows, validation, ordering and archiving.
 */
export const useConfigListEditor = (listKey: Ref<ConfigListKey>) => {
  const store = useConfigListsStore();
  const processing = ref(false);

  const definition = computed(() => store.definitionFor(listKey.value));
  const rows = computed(() => store.items(listKey.value, { includeArchived: true }));

  const siblingsOf = (parentId?: string): ConfigItem[] =>
    definition.value.parent ? rows.value.filter((r) => r.parentId === parentId) : rows.value;

  /**
   * Validates and saves an item; a name matching an archived item restores that item instead.
   */
  const save = async (draft: ConfigItem): Promise<{ ok: boolean; error?: string }> => {
    if (processing.value) return { ok: false, error: 'Another change is still saving.' };
    const name = draft.name.trim().replace(/\s+/g, ' ');
    if (!name) return { ok: false, error: 'Name is required.' };
    const maxLength = definition.value.nameMaxLength;
    if (maxLength && name.length > maxLength) {
      return { ok: false, error: `Names can be at most ${maxLength} characters.` };
    }
    const parentDef = definition.value.parent;
    if (parentDef?.required && !draft.parentId) {
      return { ok: false, error: `${parentDef.label} is required.` };
    }

    const isExisting = rows.value.some((r) => r.id === draft.id);
    const duplicate = findDuplicateByName(siblingsOf(draft.parentId), name, draft.id);
    let toSave: ConfigItem;
    if (duplicate) {
      if (isExisting || !duplicate.archived) {
        return { ok: false, error: 'An item with this name already exists.' };
      }
      toSave = { ...draft, id: duplicate.id, order: duplicate.order, name, archived: false };
    } else {
      toSave = {
        ...draft,
        name,
        id: draft.id || createEntityId('cfg'),
        order: isExisting ? draft.order : nextOrder(rows.value),
      };
    }

    processing.value = true;
    try {
      return await store.save(listKey.value, toSave);
    } finally {
      processing.value = false;
    }
  };

  /**
   * Moves an item one position up or down within its sibling group.
   */
  const move = async (id: string, direction: -1 | 1): Promise<void> => {
    if (processing.value) return;
    const current = rows.value.find((r) => r.id === id);
    if (!current) return;
    const siblings = siblingsOf(current.parentId);
    const index = siblings.findIndex((r) => r.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= siblings.length) return;
    const reordered = [...siblings];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    processing.value = true;
    try {
      await store.reorder(
        listKey.value,
        reordered.map((r) => r.id),
      );
    } finally {
      processing.value = false;
    }
  };

  /**
   * Archives an active item or restores an archived one.
   */
  const toggleArchived = async (item: ConfigItem): Promise<void> => {
    if (processing.value) return;
    processing.value = true;
    try {
      await store.setArchived(listKey.value, item.id, !item.archived);
    } finally {
      processing.value = false;
    }
  };

  return { definition, rows, processing, save, move, toggleArchived };
};
