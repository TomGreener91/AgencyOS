import { defineStore } from 'pinia';
import { ref } from 'vue';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import { dataService } from '@/services/data.service';
import { useToastStore } from '@/stores/toast.store';
import type { CrmSettings } from '@/types/config';
import type { ScoringModel } from '@/types/scoring';
import { logger } from '@/utils/logger';
import { validateScoringModel } from '@/utils/scoring';

type ActionResult = { ok: boolean; error?: string };

/**
 * Caches workspace settings documents (CRM settings merged over defaults, and the scoring model).
 */
export const useSettingsStore = defineStore('settings', () => {
  const crm = ref<CrmSettings>({ ...DEFAULT_CRM_SETTINGS });
  const scoringModel = ref<ScoringModel | null>(null);
  const isLoaded = ref(false);
  let loadPromise: Promise<void> | null = null;

  const fail = (message: string, err: unknown): ActionResult => {
    logger.error(message, err);
    useToastStore().error(message);
    return { ok: false, error: message };
  };

  const load = async (): Promise<void> => {
    try {
      const [storedCrm, storedModel] = await Promise.all([
        dataService.getSettingsDoc('crm'),
        dataService.getSettingsDoc('scoringModel'),
      ]);
      crm.value = { ...DEFAULT_CRM_SETTINGS, ...(storedCrm ?? {}) };
      scoringModel.value = storedModel ?? null;
      isLoaded.value = true;
    } catch (err: unknown) {
      fail('Unable to load workspace settings; using defaults.', err);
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
  const saveCrm = async (value: CrmSettings): Promise<ActionResult> => {
    try {
      await dataService.saveSettingsDoc('crm', value);
      crm.value = { ...value };
      return { ok: true };
    } catch (err: unknown) {
      return fail('Unable to save CRM settings.', err);
    }
  };

  /**
   * Validates and saves the scoring model; invalid models are refused with the first problem.
   */
  const saveScoringModel = async (model: ScoringModel): Promise<ActionResult> => {
    const problems = validateScoringModel(model);
    if (problems.length) return { ok: false, error: problems[0] };
    try {
      await dataService.saveSettingsDoc('scoringModel', model);
      scoringModel.value = JSON.parse(JSON.stringify(model)) as ScoringModel;
      return { ok: true };
    } catch (err: unknown) {
      return fail('Unable to save the scoring model.', err);
    }
  };

  return { crm, scoringModel, isLoaded, ensureLoaded, saveCrm, saveScoringModel };
});
