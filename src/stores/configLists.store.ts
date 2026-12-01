import { defineStore } from 'pinia';
import { ref } from 'vue';
import { CONFIG_LIST_KEYS, getConfigListDefinition } from '@/config/configLists';
import { dataService } from '@/services/data.service';
import { useToastStore } from '@/stores/toast.store';
import type {
  ConfigItem,
  ConfigListDefinition,
  ConfigListKey,
  CustomFieldDefinition,
  TaggableEntity,
} from '@/types/config';
import { customFieldListKey, fieldsFor, isCustomFieldKey } from '@/utils/customFields';
import { activeItems, sortConfigItems } from '@/utils/configItems';
import { logger } from '@/utils/logger';

type ActionResult = { ok: boolean; error?: string };

/**
 * Caches every admin-managed list (system fields and custom fields' values) plus custom field definitions.
 */
export const useConfigListsStore = defineStore('configLists', () => {
  const lists = ref<Partial<Record<ConfigListKey, ConfigItem[]>>>({});
  const customFields = ref<CustomFieldDefinition[]>([]);
  const isLoaded = ref(false);
  const isLoading = ref(false);
  let loadPromise: Promise<void> | null = null;

  const fail = (message: string, err: unknown): ActionResult => {
    logger.error(message, err);
    useToastStore().error(message);
    return { ok: false, error: message };
  };

  const optionLists = (): Partial<Record<ConfigListKey, ConfigItem[]>> =>
    Object.fromEntries(customFields.value.map((f) => [customFieldListKey(f.id), f.options ?? []]));

  /**
   * Reloads one list, or every list when no key is given; custom field options load with their fields.
   */
  const refresh = async (key?: ConfigListKey): Promise<void> => {
    isLoading.value = true;
    try {
      const reloadFields = !key || isCustomFieldKey(key);
      if (reloadFields) customFields.value = await dataService.getCustomFields();
      const systemKeys = key ? (reloadFields ? [] : [key]) : CONFIG_LIST_KEYS;
      const results = await Promise.all(systemKeys.map((k) => dataService.getConfigList(k)));
      const next = { ...lists.value, ...(reloadFields ? optionLists() : {}) };
      systemKeys.forEach((k, i) => {
        next[k] = results[i];
      });
      lists.value = next;
      if (!key) isLoaded.value = true;
    } catch (err: unknown) {
      fail('Failed to load configuration lists.', err);
    } finally {
      isLoading.value = false;
    }
  };

  /**
   * Loads all config lists once; concurrent callers share the same request.
   */
  const ensureLoaded = async (): Promise<void> => {
    if (isLoaded.value) return;
    loadPromise ??= refresh().finally(() => {
      loadPromise = null;
    });
    await loadPromise;
  };

  /**
   * Returns a list sorted per its definition, hiding archived items unless requested or kept.
   */
  const items = (
    key: ConfigListKey,
    opts: { includeArchived?: boolean; keepId?: string } = {},
  ): ConfigItem[] => {
    const all = lists.value[key] ?? [];
    const visible = opts.includeArchived ? all : activeItems(all, opts.keepId);
    return sortConfigItems(visible, definitionFor(key).ordered);
  };

  /**
   * Returns the list definition for a system field or a custom field's values.
   */
  const definitionFor = (key: ConfigListKey): ConfigListDefinition =>
    getConfigListDefinition(key, customFields.value);

  /**
   * Lists the custom fields that apply to a record type, in admin order.
   */
  const fieldsForEntity = (
    entity: TaggableEntity,
    opts: { includeArchived?: boolean } = {},
  ): CustomFieldDefinition[] => fieldsFor(entity, customFields.value, opts);

  /**
   * Creates or updates a custom field definition and reloads the cache.
   */
  const saveField = async (field: CustomFieldDefinition): Promise<ActionResult> => {
    try {
      await dataService.saveCustomField(field);
      await refresh(customFieldListKey(field.id));
      return { ok: true };
    } catch (err: unknown) {
      return fail(`Unable to save "${field.name}".`, err);
    }
  };

  /**
   * Permanently deletes a custom field and its options; callers check it holds no answers first.
   */
  const deleteField = async (fieldId: string): Promise<ActionResult> => {
    try {
      await dataService.deleteCustomField(fieldId);
      customFields.value = customFields.value.filter((f) => f.id !== fieldId);
      const next = { ...lists.value };
      delete next[customFieldListKey(fieldId)];
      lists.value = next;
      return { ok: true };
    } catch (err: unknown) {
      return fail('Unable to delete the field.', err);
    }
  };

  /**
   * Returns a Map of every item in a list (including archived) for id lookups.
   */
  const lookup = (key: ConfigListKey): Map<string, ConfigItem> =>
    new Map((lists.value[key] ?? []).map((item) => [item.id, item]));

  /**
   * Creates or updates an item and refreshes the cached list.
   */
  const save = async (key: ConfigListKey, item: ConfigItem): Promise<ActionResult> => {
    try {
      await dataService.saveConfigItem(key, item);
      await refresh(key);
      return { ok: true };
    } catch (err: unknown) {
      return fail(`Unable to save "${item.name}".`, err);
    }
  };

  /**
   * Archives or restores an item and refreshes the cached list.
   */
  const setArchived = async (
    key: ConfigListKey,
    id: string,
    archived: boolean,
  ): Promise<ActionResult> => {
    try {
      await dataService.archiveConfigItem(key, id, archived);
      await refresh(key);
      return { ok: true };
    } catch (err: unknown) {
      return fail(archived ? 'Unable to archive item.' : 'Unable to restore item.', err);
    }
  };

  /**
   * Persists a new order for a list and refreshes the cache.
   */
  const reorder = async (key: ConfigListKey, orderedIds: string[]): Promise<ActionResult> => {
    try {
      await dataService.reorderConfigList(key, orderedIds);
      await refresh(key);
      return { ok: true };
    } catch (err: unknown) {
      return fail('Unable to reorder items.', err);
    }
  };

  return {
    lists,
    customFields,
    definitionFor,
    fieldsForEntity,
    saveField,
    deleteField,
    isLoaded,
    isLoading,
    ensureLoaded,
    refresh,
    items,
    lookup,
    save,
    setArchived,
    reorder,
  };
});
