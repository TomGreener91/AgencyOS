import { storeToRefs } from 'pinia';
import { computed, onMounted, reactive } from 'vue';
import { useTagContext } from '@/composables/useTagContext';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useConfigStore } from '@/stores/config.store';
import { useStaffStore } from '@/stores/staff.store';
import type { ConfigListKey, SelectOption, TaggableEntity } from '@/types';
import { levelOptions } from '@/utils/levels';
import { tagsApplicableTo } from '@/utils/tags';

/**
 * Builds select options for CRM filter bars from admin lists, staff, tags and level names.
 */
export const useCrmFilterOptions = (tagEntity: TaggableEntity) => {
  const configLists = useConfigListsStore();
  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const { sectors, regions } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);
  const tagContext = useTagContext();

  onMounted(() => {
    void configStore.ensureLoaded();
    void staffStore.loadStaffDirectory(false);
  });

  const fromList = (key: ConfigListKey): SelectOption[] =>
    configLists.items(key).map((item) => ({ id: item.id, label: item.name }));

  const levelSelectOptions = (key: 'relationshipLevels' | 'importanceLevels'): SelectOption[] => [
    ...levelOptions(configLists.items(key)).map((o) => ({ id: String(o.value), label: o.label })),
    { id: 'unset', label: 'Not rated' },
  ];

  return reactive({
    touchpointTypes: computed(() => fromList('touchpointTypes')),
    archetypes: computed(() => fromList('archetypes')),
    levels: computed(() => fromList('leadershipLevels')),
    markets: computed(() => fromList('markets')),
    tags: computed(() =>
      tagsApplicableTo(tagEntity, tagContext.value).map((t) => ({
        id: t.id,
        label: t.name,
        subLabel: t.parentId ? tagContext.value.groups.get(t.parentId)?.name : undefined,
      })),
    ),
    staff: computed(() =>
      staffList.value
        .filter((s) => !s.archived)
        .map((s) => ({ id: s.id, label: s.fullName, subLabel: s.jobTitle })),
    ),
    sectors: computed(() =>
      sectors.value.filter((s) => !s.archived).map((s) => ({ id: s.id, label: s.name })),
    ),
    regions: computed(() =>
      regions.value.filter((r) => !r.archived).map((r) => ({ id: r.id, label: r.name })),
    ),
    relationshipLevels: computed(() => levelSelectOptions('relationshipLevels')),
    importanceLevels: computed(() => levelSelectOptions('importanceLevels')),
    leadTypes: computed(() => fromList('leadTypes')),
  });
};
