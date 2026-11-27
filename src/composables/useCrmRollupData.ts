import { storeToRefs } from 'pinia';
import { computed, type ComputedRef } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import type { RollupData } from '@/utils/orgRollups';

/**
 * Assembles the store data the organisation roll-up utilities need, tiered by the first people composite.
 */
export const useCrmRollupData = (): ComputedRef<RollupData> => {
  const crm = storeToRefs(useCrmStore());
  const configLists = useConfigListsStore();
  const { scoringModel } = storeToRefs(useSettingsStore());

  return computed(() => ({
    index: crm.orgIndex.value,
    stakeholders: crm.stakeholders.value,
    opportunities: crm.opportunities.value,
    engagements: crm.engagements.value,
    projects: crm.projects.value,
    quotes: crm.quotes.value,
    opportunityStages: configLists.lookup('opportunityStages'),
    tierDimensionId: scoringModel.value?.dimensions.find(
      (d) => d.kind === 'composite' && !d.archived && d.appliesTo.includes('stakeholder'),
    )?.id,
  }));
};
