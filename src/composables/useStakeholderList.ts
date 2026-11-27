import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useConfigStore } from '@/stores/config.store';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import { useStaffStore } from '@/stores/staff.store';
import type { ConfigListKey } from '@/types';
import type { FilterChip } from '@/utils/filters';
import { pathOf } from '@/utils/orgTree';
import {
  filterStakeholders,
  STAKEHOLDER_FILTER_DEFAULTS,
  STAKEHOLDER_FILTER_SCHEMA,
  type StakeholderFilters,
} from '@/utils/stakeholderFilters';

const FLAG_LABELS: Partial<Record<keyof StakeholderFilters, string>> = {
  mainOnly: 'Main contacts',
  overdue: 'Overdue next step',
  inactive: 'Inactive',
  rescore: 'Needs rescoring',
  archived: 'Including archived',
};

const LIST_FIELDS: Array<
  [keyof StakeholderFilters, string, ConfigListKey | 'sectors' | 'regions' | 'staff' | 'tiers']
> = [
  ['stageIds', 'Stage', 'journeyStages'],
  ['ownerIds', 'Owner', 'staff'],
  ['tierIds', 'Tier', 'tiers'],
  ['tagIds', 'Tag', 'tags'],
  ['archetypeIds', 'Archetype', 'archetypes'],
  ['leadershipLevelIds', 'Level', 'leadershipLevels'],
  ['marketIds', 'Market', 'markets'],
  ['sectorIds', 'Sector', 'sectors'],
  ['regionIds', 'Region', 'regions'],
];

/**
 * Drives the People list: URL-synced filters, filtered and sorted results, and removable filter chips.
 */
export const useStakeholderList = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const configStore = useConfigStore();
  const { stakeholders, orgIndex } = storeToRefs(crmStore);
  const { crm, scoringModel } = storeToRefs(useSettingsStore());
  const { sectors, regions } = storeToRefs(configStore);
  const { staffList } = storeToRefs(useStaffStore());
  const { filters, setFilter, setFilters, clearAll, activeCount } = useUrlFilters(
    STAKEHOLDER_FILTER_SCHEMA,
    STAKEHOLDER_FILTER_DEFAULTS,
  );

  onMounted(() => {
    void crmStore.ensureLoaded();
    void configStore.ensureLoaded();
  });

  const tierDimensionId = computed(
    () =>
      scoringModel.value?.dimensions.find(
        (d) => d.kind === 'composite' && !d.archived && d.appliesTo.includes('stakeholder'),
      )?.id,
  );

  const results = computed(() =>
    filterStakeholders(stakeholders.value, filters.value, {
      index: orgIndex.value,
      settings: crm.value,
      now: new Date(),
      tierDimensionId: tierDimensionId.value,
    }).sort((a, b) => a.fullName.localeCompare(b.fullName)),
  );

  const labelFor = (source: (typeof LIST_FIELDS)[number][2], id: string): string => {
    if (source === 'staff') return staffList.value.find((s) => s.id === id)?.fullName ?? id;
    if (source === 'sectors') return sectors.value.find((s) => s.id === id)?.name ?? id;
    if (source === 'regions') return regions.value.find((r) => r.id === id)?.name ?? id;
    if (source === 'tiers') {
      if (id === 'unscored') return 'Unscored';
      const tier = scoringModel.value?.dimensions
        .flatMap((d) => (d.kind === 'composite' ? d.tiers : []))
        .find((t) => t.id === id);
      return tier?.name ?? id;
    }
    return configLists.lookup(source).get(id)?.name ?? id;
  };

  const chips = computed<FilterChip[]>(() => {
    const f = filters.value;
    const result: FilterChip[] = [];
    if (f.q) result.push({ id: 'q', key: 'q', label: `“${f.q}”` });
    if (f.scope) {
      const suffix = f.subUnits === false ? ' (this unit only)' : '';
      result.push({
        id: 'scope',
        key: 'scope',
        label: `${pathOf(f.scope, orgIndex.value)}${suffix}`,
      });
    }
    if (f.relationship) {
      result.push({
        id: 'relationship',
        key: 'relationship',
        label: f.relationship === 'internal' ? 'Internal' : 'External',
      });
    }
    for (const [key, label, source] of LIST_FIELDS) {
      for (const value of (f[key] as string[] | undefined) ?? []) {
        result.push({
          id: `${key}:${value}`,
          key,
          value,
          label: `${label}: ${labelFor(source, value)}`,
        });
      }
    }
    for (const [key, label] of Object.entries(FLAG_LABELS)) {
      if (f[key as keyof StakeholderFilters]) result.push({ id: key, key, label });
    }
    return result;
  });

  /**
   * Removes one chip's filter (a single value for multi-value filters).
   */
  const removeChip = (chip: FilterChip): void => {
    const key = chip.key as keyof StakeholderFilters;
    if (chip.value !== undefined) {
      const current = (filters.value[key] as string[] | undefined) ?? [];
      setFilter(key, current.filter((v) => v !== chip.value) as never);
      return;
    }
    if (key === 'scope') {
      setFilters({ scope: undefined, subUnits: undefined });
      return;
    }
    setFilter(key, undefined);
  };

  return { filters, setFilter, setFilters, clearAll, activeCount, results, chips, removeChip };
};
