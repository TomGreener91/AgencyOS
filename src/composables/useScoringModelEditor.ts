import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import type { ScoreDimension, ScoreSubject, ScoringModel } from '@/types';
import { createEntityId } from '@/utils/id';
import { validateScoringModel } from '@/utils/scoring';

const EMPTY_MODEL: ScoringModel = {
  dimensions: [],
  opportunityValueScale: { min: 0, max: 5, labels: {} },
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Edits a draft copy of the scoring model; dimensions or factors already used in scores are archived, not deleted.
 */
export const useScoringModelEditor = () => {
  const settingsStore = useSettingsStore();
  const crmStore = useCrmStore();
  const { scoringModel } = storeToRefs(settingsStore);
  const draft = ref<ScoringModel>(clone(scoringModel.value ?? EMPTY_MODEL));
  const saving = ref(false);

  watch(scoringModel, (model) => {
    draft.value = clone(model ?? EMPTY_MODEL);
  });

  const errors = computed(() => validateScoringModel(draft.value));

  const usedKeys = computed(() => {
    const keys = new Set<string>();
    const snapshots = [...crmStore.stakeholders, ...crmStore.clients].map((r) => r.latestScore);
    for (const snap of snapshots) {
      if (!snap) continue;
      [snap.values, snap.factorValues, snap.totals].forEach((record) =>
        Object.keys(record).forEach((k) => keys.add(k)),
      );
    }
    return keys;
  });

  /**
   * Reports whether any stored score references a dimension or factor id.
   */
  const isUsed = (id: string): boolean => usedKeys.value.has(id);

  /**
   * Appends a new rating or composite dimension with sensible empty defaults.
   */
  const addDimension = (kind: ScoreDimension['kind']): void => {
    const base = {
      id: createEntityId('dim'),
      name: 'New dimension',
      appliesTo: ['stakeholder'] as ScoreSubject[],
    };
    const dimension: ScoreDimension =
      kind === 'rating'
        ? { ...base, kind, scale: { min: 0, max: 5, labels: {} }, color: 'blue' }
        : {
            ...base,
            kind,
            factors: [{ id: createEntityId('fac'), name: 'Factor', lowLabel: '', highLabel: '' }],
            factorScale: { min: 1, max: 5, labels: {} },
            tiers: [],
            color: 'purple',
          };
    draft.value.dimensions.push(dimension);
  };

  /**
   * Replaces a dimension in the draft.
   */
  const updateDimension = (dimension: ScoreDimension): void => {
    draft.value.dimensions = draft.value.dimensions.map((d) =>
      d.id === dimension.id ? dimension : d,
    );
  };

  /**
   * Removes an unused dimension, or archives one that stored scores reference.
   */
  const removeOrArchive = (id: string): void => {
    if (isUsed(id)) {
      draft.value.dimensions = draft.value.dimensions.map((d) =>
        d.id === id ? { ...d, archived: !d.archived } : d,
      );
      return;
    }
    draft.value.dimensions = draft.value.dimensions.filter((d) => d.id !== id);
    if (
      draft.value.map &&
      [draft.value.map.xDimensionId, draft.value.map.yDimensionId].includes(id)
    ) {
      draft.value.map = undefined;
    }
  };

  /**
   * Discards unsaved draft changes.
   */
  const reset = (): void => {
    draft.value = clone(scoringModel.value ?? EMPTY_MODEL);
  };

  /**
   * Validates and saves the draft as the workspace scoring model.
   */
  const save = async (): Promise<{ ok: boolean; error?: string }> => {
    if (errors.value.length) return { ok: false, error: errors.value[0] };
    saving.value = true;
    try {
      return await settingsStore.saveScoringModel(clone(draft.value));
    } finally {
      saving.value = false;
    }
  };

  return {
    draft,
    errors,
    saving,
    isUsed,
    addDimension,
    updateDimension,
    removeOrArchive,
    reset,
    save,
  };
};
