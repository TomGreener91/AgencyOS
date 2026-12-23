import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useStaffStore } from '@/stores/staff.store';
import type { Person } from '@/types';
import { levelLabel } from '@/utils/levels';
import { pathOf } from '@/utils/orgTree';

/**
 * Resolves human labels for a person's unit path, owner, and relationship and importance levels from the cached stores.
 */
export const usePersonLabels = () => {
  const configLists = useConfigListsStore();
  const staffStore = useStaffStore();
  const { orgIndex } = storeToRefs(useCrmStore());
  const { staffList } = storeToRefs(staffStore);

  onMounted(() => {
    void staffStore.loadStaffDirectory(false);
  });

  const staffNames = computed(() => new Map(staffList.value.map((s) => [s.id, s.fullName])));

  /** Full organisation path of the person's unit. */
  const unitPath = (s: Person): string => pathOf(s.organisationId, orgIndex.value);
  /** Name of a staff member by id. */
  const staffName = (id?: string): string | undefined =>
    id ? staffNames.value.get(id) : undefined;
  const staffPhotos = computed(() => new Map(staffList.value.map((s) => [s.id, s.avatarUrl])));
  /** Profile photo address of a staff member by id. */
  const staffPhoto = (id?: string): string | undefined =>
    id ? staffPhotos.value.get(id) : undefined;
  /** Admin name for a relationship level, or the number. */
  const relationshipLabel = (level: number | undefined): string =>
    levelLabel(level, configLists.items('relationshipLevels', { includeArchived: true }));
  /** Admin name for an importance level, or the number. */
  const importanceLabel = (level: number | undefined): string =>
    levelLabel(level, configLists.items('importanceLevels', { includeArchived: true }));

  return { unitPath, staffName, staffPhoto, relationshipLabel, importanceLabel };
};
