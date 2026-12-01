import { storeToRefs } from 'pinia';
import { computed, type ComputedRef } from 'vue';
import { useCrmStore } from '@/stores/crm.store';
import type { RollupData } from '@/utils/orgRollups';

/**
 * Assembles the reference data the organisation roll-up utilities need (no activity arrays).
 */
export const useCrmRollupData = (): ComputedRef<RollupData> => {
  const crm = storeToRefs(useCrmStore());

  return computed(() => ({
    index: crm.orgIndex.value,
    stakeholders: crm.stakeholders.value,
    projects: crm.projects.value,
  }));
};
