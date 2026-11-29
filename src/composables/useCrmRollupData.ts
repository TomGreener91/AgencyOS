import { storeToRefs } from 'pinia';
import { computed, type ComputedRef } from 'vue';
import { useCrmStore } from '@/stores/crm.store';
import type { RollupData } from '@/utils/orgRollups';

/**
 * Assembles the store data the organisation roll-up utilities need.
 */
export const useCrmRollupData = (): ComputedRef<RollupData> => {
  const crm = storeToRefs(useCrmStore());

  return computed(() => ({
    index: crm.orgIndex.value,
    stakeholders: crm.stakeholders.value,
    engagements: crm.engagements.value,
    actions: crm.actions.value,
    projects: crm.projects.value,
    quotes: crm.quotes.value,
  }));
};
