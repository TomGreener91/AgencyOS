import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import { useStaffStore } from '@/stores/staff.store';
import type { ScoreTier, Stakeholder } from '@/types';
import { pathOf } from '@/utils/orgTree';

/**
 * Resolves human labels for a person's unit path, stage, owner and tier from the cached stores.
 */
export const useStakeholderLabels = () => {
  const configLists = useConfigListsStore();
  const staffStore = useStaffStore();
  const { orgIndex } = storeToRefs(useCrmStore());
  const { staffList } = storeToRefs(staffStore);
  const { scoringModel } = storeToRefs(useSettingsStore());

  onMounted(() => {
    void staffStore.loadStaffDirectory(false);
  });

  const staffNames = computed(() => new Map(staffList.value.map((s) => [s.id, s.fullName])));
  const tiers = computed(
    () =>
      new Map<string, ScoreTier>(
        (scoringModel.value?.dimensions ?? []).flatMap((d) =>
          d.kind === 'composite' ? d.tiers.map((t) => [t.id, t] as const) : [],
        ),
      ),
  );

  /** Full organisation path of the person's unit. */
  const unitPath = (s: Stakeholder): string => pathOf(s.clientId, orgIndex.value);
  /** Name of the person's journey stage, if any. */
  const stageName = (s: Stakeholder): string | undefined =>
    s.journeyStageId ? configLists.lookup('journeyStages').get(s.journeyStageId)?.name : undefined;
  /** Name of a staff member by id. */
  const staffName = (id?: string): string | undefined =>
    id ? staffNames.value.get(id) : undefined;
  /** The first tier the person's latest score reached. */
  const tierOf = (s: Stakeholder): ScoreTier | undefined => {
    for (const tierId of Object.values(s.latestScore?.tierIds ?? {})) {
      const tier = tiers.value.get(tierId);
      if (tier) return tier;
    }
    return undefined;
  };

  return { unitPath, stageName, staffName, tierOf, tiers };
};
