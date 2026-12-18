import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import {
  CRM_COMMERCIAL_FEATURE_KEYS,
  FEATURE_DEFINITIONS,
  FEATURE_GROUPS,
  type FeatureDefinition,
  type FeatureGroupId,
  type FeatureKey,
  type FeatureOverrides,
} from '@/constants/features';
import { useCrmStore } from '@/stores/crm.store';
import { useFeaturesStore } from '@/stores/features.store';
import { isDisabledByParent, isFeatureEnabled, normalizeFeatureOverrides } from '@/utils/features';

/**
 * Manages draft editing, group filtering, presets and persistence for the Admin Features tab.
 */
export const useAdminFeatures = () => {
  const featuresStore = useFeaturesStore();
  const crmStore = useCrmStore();
  const { overrides, isSaving } = storeToRefs(featuresStore);

  const selectedGroup = ref<FeatureGroupId>('pages');
  const draft = ref<FeatureOverrides>({ ...overrides.value });

  watch(
    overrides,
    (next) => {
      draft.value = { ...next };
    },
    { deep: true },
  );

  const isDirty = computed(() => {
    const a = normalizeFeatureOverrides(draft.value);
    const b = normalizeFeatureOverrides(overrides.value);
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (a[key as FeatureKey] !== b[key as FeatureKey]) return true;
    }
    return false;
  });

  const activeGroup = computed(
    () => FEATURE_GROUPS.find((g) => g.id === selectedGroup.value) ?? FEATURE_GROUPS[0],
  );

  const itemsInGroup = (groupId: FeatureGroupId): FeatureDefinition[] =>
    FEATURE_DEFINITIONS.filter((def) => def.group === groupId);

  const currentItems = computed(() => itemsInGroup(selectedGroup.value));

  /** Counts how many items in a group are effectively enabled in the current draft. */
  const groupCounts = (groupId: FeatureGroupId): { enabled: number; total: number } => {
    const items = itemsInGroup(groupId);
    const enabled = items.filter((item) => isFeatureEnabled(draft.value, item.key)).length;
    return { enabled, total: items.length };
  };

  /** Whether an item's own toggle is currently enabled in the draft. */
  const isOwnEnabled = (key: FeatureKey): boolean => draft.value[key] !== false;

  /** Whether an item is turned off because a parent page or tab is disabled. */
  const isParentOff = (key: FeatureKey): boolean => isDisabledByParent(draft.value, key);

  /** Whether an item is effectively active in the draft (self and ancestors enabled). */
  const isEffectiveEnabled = (key: FeatureKey): boolean => isFeatureEnabled(draft.value, key);

  /** Toggles one feature key in the draft. */
  const toggleFeature = (key: FeatureKey): void => {
    const next = { ...draft.value };
    if (next[key] === false) {
      delete next[key];
    } else {
      next[key] = false;
    }
    draft.value = next;
  };

  /** Turns off all CRM project, pipeline and revenue elements in the draft. */
  const applyHideCrmCommercial = (): void => {
    const next = { ...draft.value };
    for (const key of CRM_COMMERCIAL_FEATURE_KEYS) {
      next[key] = false;
    }
    draft.value = next;
  };

  /** Re-enables every page, tab, metric and element in the draft. */
  const resetAllOn = (): void => {
    draft.value = {};
  };

  /** Discards unsaved draft changes back to stored settings. */
  const discard = (): void => {
    draft.value = { ...overrides.value };
  };

  /** Persists the current draft globally and reloads CRM projects if newly enabled. */
  const save = async (): Promise<void> => {
    const ok = await featuresStore.save(draft.value);
    if (
      ok &&
      crmStore.isLoaded &&
      featuresStore.needsCrmProjects &&
      crmStore.projects.length === 0
    ) {
      void crmStore.reload('projects');
    }
  };

  return {
    groups: FEATURE_GROUPS,
    selectedGroup,
    activeGroup,
    currentItems,
    isDirty,
    isSaving,
    groupCounts,
    isOwnEnabled,
    isParentOff,
    isEffectiveEnabled,
    toggleFeature,
    applyHideCrmCommercial,
    resetAllOn,
    discard,
    save,
  };
};
