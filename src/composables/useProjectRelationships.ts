import { storeToRefs } from 'pinia';
import { computed, onMounted, type Ref } from 'vue';
import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { Project, Stakeholder } from '@/types';
import { formatDate } from '@/utils/format';
import { isInfluenced, isSingleThreaded } from '@/utils/pipeline';

/**
 * Drives a project's "where it came from" card: its people, details, influence and single-thread flags.
 */
export const useProjectRelationships = (project: Ref<Project>) => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { stakeholderLookup, engagements } = storeToRefs(crmStore);
  const { staffName } = useStakeholderLabels();

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const people = computed(() =>
    (project.value.stakeholderIds ?? [])
      .map((id) => stakeholderLookup.value.get(id))
      .filter((s): s is Stakeholder => Boolean(s)),
  );
  const influenced = computed(() => isInfluenced(project.value, engagements.value));
  const singleThreaded = computed(() => isSingleThreaded(project.value, stakeholderLookup.value));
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
    () => authStore.hasAccess('crm', 'edit_client') || authStore.hasAccess('crm', 'create_client'),
  );

  return { people, influenced, singleThreaded, details, canEdit };
};
