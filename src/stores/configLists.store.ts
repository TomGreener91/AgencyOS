import { defineStore } from 'pinia';
import { ref } from 'vue';
import { CONFIG_LIST_KEYS, CONFIG_LISTS } from '@/config/configLists';
import { dataService } from '@/services/data.service';
import { useToastStore } from '@/stores/toast.store';
import type { ConfigItem, ConfigListKey } from '@/types/config';
import { activeItems, sortConfigItems } from '@/utils/configItems';
import { logger } from '@/utils/logger';

type ActionResult = { ok: boolean; error?: string };

/**
 * Caches every admin-managed config list and exposes sorted, archive-aware accessors and mutations.
 */
export const useConfigListsStore = defineStore('configLists', () => {
  const lists = ref<Partial<Record<ConfigListKey, ConfigItem[]>>>({});
  const isLoaded = ref(false);
  const isLoading = ref(false);
  let loadPromise: Promise<void> | null = null;

  const fail = (message: string, err: unknown): ActionResult => {
    logger.error(message, err);
    useToastStore().error(message);
    return { ok: false, error: message };
  };

  /**
   * Reloads one list, or every registered list when no key is given.
   */
  const refresh = async (key?: ConfigListKey): Promise<void> => {
    const keys = key ? [key] : CONFIG_LIST_KEYS;
    isLoading.value = true;
    try {
      const results = await Promise.all(keys.map((k) => dataService.getConfigList(k)));
      const next = { ...lists.value };
      keys.forEach((k, i) => {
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
    return sortConfigItems(visible, CONFIG_LISTS[key].ordered);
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
