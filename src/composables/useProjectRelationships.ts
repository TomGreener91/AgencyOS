import { storeToRefs } from 'pinia';
import { computed, onMounted, type Ref } from 'vue';
import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { Project, Stakeholder } from '@/types';
import { formatDate } from '@/utils/format';
import { isInfluenced, isSingleThreaded } from '@/utils/pipeline';

/**
 * Drives a project's relationship section: its people, linked touchpoints, influence and single-thread flags.
 */
export const useProjectRelationships = (project: Ref<Project>) => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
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
  const touchpoints = computed(() => {
    const ids = new Set(project.value.stakeholderIds ?? []);
    return engagements.value
      .filter(
        (e) =>
          e.projectIds?.includes(project.value.id) ||
          (e.stakeholderIds ?? []).some((id) => ids.has(id)),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  });
  const influenced = computed(() => isInfluenced(project.value, engagements.value));
  const singleThreaded = computed(() => isSingleThreaded(project.value, stakeholderLookup.value));
  const details = computed(() => {
    const p = project.value;
    const leadType =
      p.status === 'Lead' && p.leadTypeId
        ? configLists.lookup('leadTypes').get(p.leadTypeId)?.name
        : undefined;
    return [
      ...(p.status === 'Lead' ? [{ label: 'Lead type', value: leadType }] : []),
      {
        label: 'Strategic value',
        value:
          p.strategicValue && `${p.strategicValue[0]?.toUpperCase()}${p.strategicValue.slice(1)}`,
      },
      { label: 'Our lead', value: staffName(p.leadStaffId) },
      { label: 'Involved since', value: p.involvedAt ? formatDate(p.involvedAt) : undefined },
      { label: DEFAULT_CRM_SETTINGS.externalRefLabel, value: p.externalRef },
    ];
  });
  const canEdit = computed(
    () => authStore.hasAccess('crm', 'edit_client') || authStore.hasAccess('crm', 'create_client'),
  );
  const canLog = computed(
    () =>
      authStore.hasAccess('engagements', 'create') || authStore.hasAccess('engagements', 'edit'),
  );

  return { people, touchpoints, influenced, singleThreaded, details, canEdit, canLog };
};
