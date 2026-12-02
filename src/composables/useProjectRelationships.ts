import { storeToRefs } from 'pinia';
import { computed, onMounted, type Ref } from 'vue';
import { usePersonLabels } from '@/composables/usePersonLabels';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { Project, Person } from '@/types';
import { formatDate } from '@/utils/format';
import { isSingleThreaded } from '@/utils/pipeline';

/**
 * Drives a project's "where it came from" card: its people, details, influence and single-thread flags.
 */
export const useProjectRelationships = (project: Ref<Project>) => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { personLookup } = storeToRefs(crmStore);
  const { staffName } = usePersonLabels();

  onMounted(() => {
    if (authStore.hasAccess('crm', 'view')) void crmStore.ensureLoaded();
  });

  const people = computed(() =>
    (project.value.personIds ?? [])
      .map((id) => personLookup.value.get(id))
      .filter((s): s is Person => Boolean(s)),
  );
  const influenced = computed(() => Boolean(project.value.influenced));
  const singleThreaded = computed(() => isSingleThreaded(project.value, personLookup.value));
  const details = computed(() => {
    const p = project.value;
    return [
      {
        label: 'Strategic value',
        value:
          p.strategicValue && `${p.strategicValue[0]?.toUpperCase()}${p.strategicValue.slice(1)}`,
      },
      { label: 'Our lead', value: staffName(p.leadStaffId) },
      { label: 'Involved since', value: p.involvedAt ? formatDate(p.involvedAt) : undefined },
    ];
  });
  const canEdit = computed(
    () =>
      authStore.hasAccess('crm', 'edit_organisation') ||
      authStore.hasAccess('crm', 'create_organisation'),
  );

  return { people, influenced, singleThreaded, details, canEdit };
};
