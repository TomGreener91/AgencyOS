import { defineStore } from 'pinia';
import { ref } from 'vue';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import { dataService } from '@/services/data.service';
import { useToastStore } from '@/stores/toast.store';
import type { CrmSettings } from '@/types/config';
import { logger } from '@/utils/logger';

/**
 * Caches workspace settings documents, merged over engine defaults.
 */
export const useSettingsStore = defineStore('settings', () => {
  const crm = ref<CrmSettings>({ ...DEFAULT_CRM_SETTINGS });
  const isLoaded = ref(false);
  let loadPromise: Promise<void> | null = null;

  const load = async (): Promise<void> => {
    try {
      const stored = await dataService.getSettingsDoc('crm');
      crm.value = { ...DEFAULT_CRM_SETTINGS, ...(stored ?? {}) };
      isLoaded.value = true;
    } catch (err: unknown) {
      logger.error('Failed to load workspace settings:', err);
      useToastStore().error('Unable to load workspace settings; using defaults.');
    }
  };

  /**
   * Loads settings once; concurrent callers share the same request.
   */
  const ensureLoaded = async (): Promise<void> => {
    if (isLoaded.value) return;
    loadPromise ??= load().finally(() => {
      loadPromise = null;
    });
    await loadPromise;
  };

  /**
   * Saves the CRM settings document and updates the cache.
   */
  const saveCrm = async (value: CrmSettings): Promise<{ ok: boolean; error?: string }> => {
    try {
      await dataService.saveSettingsDoc('crm', value);
      crm.value = { ...value };
      return { ok: true };
    } catch (err: unknown) {
      const message = 'Unable to save CRM settings.';
      logger.error(message, err);
      useToastStore().error(message);
      return { ok: false, error: message };
    }
  };

  return { crm, isLoaded, ensureLoaded, saveCrm };
});
