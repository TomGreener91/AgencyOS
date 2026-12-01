import { storeToRefs } from 'pinia';
import { computed, ref, type Ref } from 'vue';
import { useCrmRollupData } from '@/composables/useCrmRollupData';
import { useReferenceRecord } from '@/composables/useReferenceRecord';
import { useTagContext } from '@/composables/useTagContext';
import { useUnitActivityCounts } from '@/composables/useUnitActivityCounts';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { Client, Project, ResourceLink, LevelKind } from '@/types';
import { formatDateRangeLabel, type DateRangeValue } from '@/utils/date';
import { computeOrgRollup } from '@/utils/orgRollups';
import {
  ancestorsOf,
  descendantIdsOf,
  resolveInherited,
  resolveRelationship,
} from '@/utils/orgTree';
import { inheritedAlertSources } from '@/utils/tags';

/**
 * Drives the organisation page: the unit, its ancestors and children, roll-ups, projects and alerts.
 */
export const useOrganisationDetail = (clientId: Ref<string>) => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { orgIndex, projects, isLoaded } = storeToRefs(crmStore);
  const rollupData = useCrmRollupData();
  const tagContext = useTagContext();

  const includeDescendants = ref(true);
  const dateRange = ref<DateRangeValue>({ preset: 'quarter' });
  const periodLabel = computed(() => formatDateRangeLabel(dateRange.value, 'prose'));
  const { activity } = useUnitActivityCounts(clientId, includeDescendants, dateRange);

  const { record: unit } = useReferenceRecord<Client>(
    'clients',
    clientId,
    () => orgIndex.value.byId.get(clientId.value),
    () => isLoaded.value,
  );
  const ancestors = computed(() => ancestorsOf(clientId.value, orgIndex.value));
  const children = computed(() =>
    (orgIndex.value.children.get(clientId.value) ?? []).filter((c) => !c.archived),
  );
  const relationship = computed(() => resolveRelationship(clientId.value, orgIndex.value));
  const scopeIds = computed(() =>
    includeDescendants.value
      ? descendantIdsOf(clientId.value, orgIndex.value)
      : new Set([clientId.value]),
  );

  // A unit fetched before the store loaded isn't held, and saving it would take the create path.
  const isHeld = computed(() => orgIndex.value.byId.has(clientId.value));
  const canEdit = computed(
    () =>
      isLoaded.value &&
      isHeld.value &&
      (authStore.hasAccess('crm', 'edit_client') || authStore.hasAccess('crm', 'create_client')),
  );

  const rollup = computed(() =>
    unit.value
      ? computeOrgRollup(clientId.value, rollupData.value, {
          includeDescendants: includeDescendants.value,
          activity: activity.value,
        })
      : null,
  );

  // Alert tags on parent organisations show beside the unit's own tags, keyed to the nearest parent.
  const inheritedAlertTags = computed(() =>
    inheritedAlertSources(ancestors.value, unit.value?.tagIds ?? [], tagContext.value),
  );
  const headerTagIds = computed(() => [
    ...(unit.value?.tagIds ?? []),
    ...Object.keys(inheritedAlertTags.value),
  ]);

  const inherited = (field: 'sectorId' | 'regionId') =>
    resolveInherited(clientId.value, field, orgIndex.value);

  const scopedProjects = computed<Array<Project & { revenue: number; unitName: string }>>(() =>
    projects.value
      .filter((p) => scopeIds.value.has(p.clientId))
      .map((p) => ({
        ...p,
        revenue: p.approvedRevenue ?? 0,
        unitName: orgIndex.value.byId.get(p.clientId)?.name ?? '',
      })),
  );

  /**
   * Saves the unit's links list.
   */
  const saveLinks = async (links: ResourceLink[]): Promise<void> => {
    if (!unit.value) return;
    await crmStore.saveClient({ ...unit.value, links });
  };

  /**
   * Archives or restores the unit; people, projects and history keep their link.
   */
  const toggleArchived = async (): Promise<void> => {
    if (unit.value) await crmStore.saveClient({ ...unit.value, archived: !unit.value.archived });
  };

  /**
   * Sets the unit's relationship or importance level, recording the change in its history.
   */
  const setLevel = async (kind: LevelKind, value: number): Promise<void> => {
    if (!unit.value) return;
    const field = kind === 'relationship' ? 'relationshipLevel' : 'importanceLevel';
    await crmStore.saveClient({ ...unit.value, [field]: value });
  };

  return {
    unit,
    ancestors,
    children,
    relationship,
    includeDescendants,
    dateRange,
    periodLabel,
    rollup,
    activityLoaded: computed(() => activity.value !== undefined),
    headerTagIds,
    inheritedAlertTags,
    scopeIds,
    isHeld,
    canEdit,
    inherited,
    projects: scopedProjects,
    saveLinks,
    toggleArchived,
    setLevel,
  };
};
