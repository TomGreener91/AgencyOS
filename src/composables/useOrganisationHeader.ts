import { storeToRefs } from 'pinia';
import { computed, onMounted, type Ref } from 'vue';
import { useCrmRollupData } from '@/composables/useCrmRollupData';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useConfigStore } from '@/stores/config.store';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import { useStaffStore } from '@/stores/staff.store';
import type { ConfigItem } from '@/types';
import { countsByUnit } from '@/utils/orgRollups';
import { resolveInherited } from '@/utils/orgTree';
import { dimensionsFor } from '@/utils/scoring';

/**
 * Resolves the display labels for an organisation header: type, tags, inherited context, owners and scoring.
 */
export const useOrganisationHeader = (clientId: Ref<string>) => {
  const configLists = useConfigListsStore();
  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const { orgIndex } = storeToRefs(useCrmStore());
  const { sectors, regions } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);
  const { scoringModel } = storeToRefs(useSettingsStore());
  const rollupData = useCrmRollupData();

  onMounted(() => {
    void configStore.ensureLoaded();
    void staffStore.loadStaffDirectory(false);
  });

  const unit = computed(() => orgIndex.value.byId.get(clientId.value));

  const unitType = computed(() =>
    unit.value?.unitTypeId
      ? configLists.lookup('organisationUnitTypes').get(unit.value.unitTypeId)
      : undefined,
  );

  const tags = computed<ConfigItem[]>(() => {
    const lookup = configLists.lookup('tags');
    return (unit.value?.tagIds ?? [])
      .map((id) => lookup.get(id))
      .filter((t): t is ConfigItem => Boolean(t && !t.archived));
  });

  const contextParts = computed(() => {
    const describe = (
      field: 'sectorId' | 'marketId' | 'regionId',
      name?: string,
    ): string | null => {
      if (!name) return null;
      const { inheritedFromId } = resolveInherited(clientId.value, field, orgIndex.value);
      return inheritedFromId ? `${name} (inherited)` : name;
    };
    const value = (field: 'sectorId' | 'marketId' | 'regionId') =>
      resolveInherited(clientId.value, field, orgIndex.value).value;
    return [
      describe('sectorId', sectors.value.find((s) => s.id === value('sectorId'))?.name),
      describe('marketId', configLists.lookup('markets').get(value('marketId') ?? '')?.name),
      describe('regionId', regions.value.find((r) => r.id === value('regionId'))?.name),
    ].filter((part): part is string => Boolean(part));
  });

  const ownerNames = computed(() =>
    (unit.value?.ownerIds ?? [])
      .map((id) => staffList.value.find((s) => s.id === id)?.fullName)
      .filter(Boolean)
      .join(', '),
  );

  const hasOrgScoring = computed(
    () => dimensionsFor(scoringModel.value, 'organisation').length > 0,
  );

  const counts = computed(() => countsByUnit(rollupData.value));

  /**
   * Returns subtree people and projects-being-pursued counts for a unit.
   */
  const countsFor = (id: string) => counts.value.get(id) ?? { people: 0, openPipeline: 0 };

  return { unitType, tags, contextParts, ownerNames, hasOrgScoring, countsFor };
};
