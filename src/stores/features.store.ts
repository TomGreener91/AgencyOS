import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { FeatureKey, FeatureOverrides } from '@/constants/features';
import { dataService } from '@/services/data.service';
import { useToastStore } from '@/stores/toast.store';
import { crmNeedsProjects, isFeatureEnabled, normalizeFeatureOverrides } from '@/utils/features';
import { logger } from '@/utils/logger';

/**
 * Holds global runtime feature overrides (loaded with the session and editable by admins).
 */
export const useFeaturesStore = defineStore('features', () => {
  const overrides = ref<FeatureOverrides>({});
  const isSaving = ref(false);

  /** Whether a page, tab, metric or UI element is enabled under current workspace settings. */
  const isEnabled = (key: FeatureKey): boolean => isFeatureEnabled(overrides.value, key);

  /** Whether any CRM feature that displays projects, pipeline or revenue is enabled. */
  const needsCrmProjects = computed<boolean>(() => crmNeedsProjects(overrides.value));

  /** Replaces in-memory overrides from the session or settings API. */
  const setOverrides = (next: FeatureOverrides): void => {
    overrides.value = normalizeFeatureOverrides(next);
  };

  /** Re-fetches workspace feature overrides from the API. */
  const refresh = async (): Promise<void> => {
    try {
      setOverrides(await dataService.getFeatureSettings());
    } catch (err: unknown) {
      logger.error('Failed to load workspace feature settings:', err);
      useToastStore().error('Unable to load feature settings.');
    }
  };

  /** Saves updated workspace feature overrides globally and reflects them immediately. */
  const save = async (next: FeatureOverrides): Promise<boolean> => {
    const toastStore = useToastStore();
    isSaving.value = true;
    try {
      const saved = await dataService.saveFeatureSettings(normalizeFeatureOverrides(next));
      setOverrides(saved);
      toastStore.success('Workspace feature settings saved.');
      return true;
    } catch (err: unknown) {
      logger.error('Failed to save workspace feature settings:', err);
      toastStore.error('Unable to save feature settings.');
      return false;
    } finally {
      isSaving.value = false;
    }
  };

  return {
    overrides,
    isSaving,
    isEnabled,
    needsCrmProjects,
    setOverrides,
    refresh,
    save,
  };
});
