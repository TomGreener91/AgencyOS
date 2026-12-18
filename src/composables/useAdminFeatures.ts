import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import type { FeatureDefinition, FeatureKey, FeatureOverrides } from '@/constants/features';
import {
  FEATURE_PAGES,
  featureDefinitionOf,
  pageChildKeys,
  sectionFeatureKeys,
  type FeaturePage,
  type FeaturePageId,
  type FeatureSection,
  type FeatureSubSection,
} from '@/constants/featureTree';
import { useCrmStore } from '@/stores/crm.store';
import { useFeaturesStore } from '@/stores/features.store';
import { isDisabledByParent, isFeatureEnabled, normalizeFeatureOverrides } from '@/utils/features';

export type FilteredSection = {
  section: FeatureSection;
  metrics: FeatureDefinition[];
  elements: FeatureDefinition[];
  subSections: Array<{
    sub: FeatureSubSection;
    metrics: FeatureDefinition[];
    elements: FeatureDefinition[];
  }>;
  hasChildren: boolean;
};

const matchesQuery = (q: string, text: string, description?: string): boolean =>
  text.toLowerCase().includes(q) || Boolean(description?.toLowerCase().includes(q));

const splitByKind = (
  keys: readonly FeatureKey[],
): { metrics: FeatureDefinition[]; elements: FeatureDefinition[] } => {
  const defs = keys.map(featureDefinitionOf);
  return {
    metrics: defs.filter((d) => d.kind === 'metric'),
    elements: defs.filter((d) => d.kind !== 'metric'),
  };
};

/**
 * Manages the 3-tier Page → Section/Tab → Item draft editor for the Admin › Features tab.
 */
export const useAdminFeatures = () => {
  const featuresStore = useFeaturesStore();
  const crmStore = useCrmStore();
  const { overrides, isSaving } = storeToRefs(featuresStore);

  const selectedPageId = ref<FeaturePageId>('my_data');
  const searchQuery = ref('');
  const expandedSections = ref<Record<string, boolean>>({});
  const selectedSubTab = ref<Record<string, string>>({});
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

  const activePage = computed<FeaturePage>(
    () => FEATURE_PAGES.find((p) => p.id === selectedPageId.value) ?? FEATURE_PAGES[0],
  );

  const isParentOff = (key: FeatureKey): boolean => isDisabledByParent(draft.value, key);
  const isEffectiveEnabled = (key: FeatureKey): boolean => isFeatureEnabled(draft.value, key);

  /** Summarises a page's enabled status and child toggle counts for the left page rail. */
  const pageStatus = (page: FeaturePage): { isPageOn: boolean; enabled: number; total: number } => {
    const isPageOn = page.toggleKey ? isFeatureEnabled(draft.value, page.toggleKey) : true;
    const children = pageChildKeys(page);
    const enabled = children.filter((key) => isFeatureEnabled(draft.value, key)).length;
    return { isPageOn, enabled, total: children.length };
  };

  /** Counts how many child items inside a section are currently enabled. */
  const sectionCounts = (section: FeatureSection): { enabled: number; total: number } => {
    const keys = sectionFeatureKeys(section).filter((k) => k !== section.toggleKey);
    const enabled = keys.filter((key) => isFeatureEnabled(draft.value, key)).length;
    return { enabled, total: keys.length };
  };

  const hasSearch = computed(() => searchQuery.value.trim().length > 0);

  /** Sections of the active page filtered by the current search query, with items grouped into metrics vs elements. */
  const visibleSections = computed<FilteredSection[]>(() => {
    const q = searchQuery.value.trim().toLowerCase();
    const result: FilteredSection[] = [];

    for (const section of activePage.value.sections) {
      const sectionMatches = !q || matchesQuery(q, section.label, section.description);
      const rawItems = section.items ?? [];
      const matchingItems = sectionMatches
        ? rawItems
        : rawItems.filter((key) => {
            const def = featureDefinitionOf(key);
            return matchesQuery(q, def.label, def.description);
          });

      const matchingSubs = (section.subSections ?? [])
        .map((sub) => {
          const subMatches = sectionMatches || matchesQuery(q, sub.label, sub.description);
          const subKeys = subMatches
            ? sub.items
            : sub.items.filter((key) => {
                const def = featureDefinitionOf(key);
                return matchesQuery(q, def.label, def.description);
              });
          return { sub, ...splitByKind(subKeys), keep: subMatches || subKeys.length > 0 };
        })
        .filter((entry) => entry.keep)
        .map(({ sub, metrics, elements }) => ({ sub, metrics, elements }));

      const hasChildren = rawItems.length > 0 || (section.subSections?.length ?? 0) > 0;
      if (sectionMatches || matchingItems.length > 0 || matchingSubs.length > 0) {
        result.push({
          section,
          ...splitByKind(matchingItems),
          subSections: matchingSubs,
          hasChildren,
        });
      }
    }
    return result;
  });

  const expandableIds = computed(() =>
    visibleSections.value.filter((entry) => entry.hasChildren).map((entry) => entry.section.id),
  );

  const isSectionExpanded = (sectionId: string): boolean =>
    hasSearch.value || Boolean(expandedSections.value[sectionId]);

  const toggleSection = (sectionId: string): void => {
    expandedSections.value = {
      ...expandedSections.value,
      [sectionId]: !expandedSections.value[sectionId],
    };
  };

  const expandAll = (): void => {
    const next = { ...expandedSections.value };
    for (const id of expandableIds.value) next[id] = true;
    expandedSections.value = next;
  };

  const collapseAll = (): void => {
    const next = { ...expandedSections.value };
    for (const id of expandableIds.value) next[id] = false;
    expandedSections.value = next;
  };

  const activeSubTabId = (
    sectionId: string,
    subs: ReadonlyArray<{ sub: FeatureSubSection }>,
  ): string => {
    const chosen = selectedSubTab.value[sectionId];
    return chosen !== undefined && subs.some((s) => s.sub.id === chosen)
      ? chosen
      : (subs[0]?.sub.id ?? '');
  };

  const selectSubTab = (sectionId: string, subId: string): void => {
    selectedSubTab.value = { ...selectedSubTab.value, [sectionId]: subId };
  };

  const selectPage = (pageId: FeaturePageId): void => {
    selectedPageId.value = pageId;
    searchQuery.value = '';
  };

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
    pages: FEATURE_PAGES,
    selectedPageId,
    activePage,
    searchQuery,
    hasSearch,
    visibleSections,
    expandableIds,
    isDirty,
    isSaving,
    pageStatus,
    sectionCounts,
    isParentOff,
    isEffectiveEnabled,
    isSectionExpanded,
    toggleSection,
    expandAll,
    collapseAll,
    activeSubTabId,
    selectSubTab,
    selectPage,
    toggleFeature,
    resetAllOn,
    discard,
    save,
  };
};
