import { storeToRefs } from 'pinia';
import { computed, ref, type Ref } from 'vue';
import { useCrmRollupData } from '@/composables/useCrmRollupData';
import { useReferenceRecord } from '@/composables/useReferenceRecord';
import { useTagContext } from '@/composables/useTagContext';
import { useUnitActivityCounts } from '@/composables/useUnitActivityCounts';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { Project, ResourceLink, LevelKind } from '@/types';
import {
  formatDateKey,
  formatDateRangeLabel,
  resolveDateRange,
  type DateRangeValue,
} from '@/utils/date';
import { mainContactChanges } from '@/utils/mainContacts';
import { computeOrgRollup } from '@/utils/orgRollups';
import { byNewestProject } from '@/utils/project';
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
export const useOrganisationDetail = (organisationId: Ref<string>) => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { orgIndex, projects, isLoaded } = storeToRefs(crmStore);
  const rollupData = useCrmRollupData();
  const tagContext = useTagContext();

  const includeDescendants = ref(true);
  const dateRange = ref<DateRangeValue>({ preset: 'quarter' });
  const periodLabel = computed(() => formatDateRangeLabel(dateRange.value, 'prose'));
  const period = computed(() => {
    const { start, end } = resolveDateRange(dateRange.value, new Date());
    return { from: formatDateKey(start), to: formatDateKey(end) };
  });
  const { activity } = useUnitActivityCounts(organisationId, includeDescendants, dateRange);

  const { record: unit } = useReferenceRecord(
    'organisations',
    organisationId,
    () => orgIndex.value.byId.get(organisationId.value),
    () => isLoaded.value,
  );
  const ancestors = computed(() => ancestorsOf(organisationId.value, orgIndex.value));
  const children = computed(() =>
    (orgIndex.value.children.get(organisationId.value) ?? []).filter((c) => !c.archived),
  );
  const relationship = computed(() => resolveRelationship(organisationId.value, orgIndex.value));
  const scopeIds = computed(() =>
    includeDescendants.value
      ? descendantIdsOf(organisationId.value, orgIndex.value)
      : new Set([organisationId.value]),
  );

  // A unit fetched before the store loaded isn't held, and saving it would take the create path.
  const isHeld = computed(() => orgIndex.value.byId.has(organisationId.value));
  const canEdit = computed(
    () =>
      isLoaded.value &&
      isHeld.value &&
      (authStore.hasAccess('crm', 'edit_organisation') ||
        authStore.hasAccess('crm', 'create_organisation')),
  );

  const rollup = computed(() =>
    unit.value
      ? computeOrgRollup(organisationId.value, rollupData.value, {
          includeDescendants: includeDescendants.value,
          activity: activity.value,
          period: period.value,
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
    resolveInherited(organisationId.value, field, orgIndex.value);

  const scopedProjects = computed<Array<Project & { revenue: number; unitName: string }>>(() =>
    projects.value
      .filter((p) => scopeIds.value.has(p.organisationId))
      .map((p) => ({
        ...p,
        revenue: p.approvedRevenue ?? 0,
        unitName: orgIndex.value.byId.get(p.organisationId)?.name ?? '',
      }))
      .sort(byNewestProject),
  );

  /**
   * Saves the unit's links list.
   */
  const saveLinks = async (links: ResourceLink[]): Promise<void> => {
    if (!unit.value) return;
    await crmStore.saveOrganisation({ ...unit.value, links });
  };

  /**
   * Archives or restores the unit; people, projects and touchpoints keep their link.
   */
  const toggleArchived = async (): Promise<void> => {
    if (unit.value)
      await crmStore.saveOrganisation({ ...unit.value, archived: !unit.value.archived });
  };

  /**
   * Sets the unit's relationship or importance level.
   */
  const setLevel = async (kind: LevelKind, value: number): Promise<void> => {
    if (!unit.value) return;
    const field = kind === 'relationship' ? 'relationshipLevel' : 'importanceLevel';
    await crmStore.saveOrganisation({ ...unit.value, [field]: value });
  };

  /**
   * Makes exactly `ids` the main contacts, flagging or unflagging only the people that change.
   */
  const setMainContacts = async (ids: string[]): Promise<void> => {
    const { add, remove } = mainContactChanges(rollup.value?.mainContactIds ?? [], ids);
    const byId = new Map(crmStore.people.map((p) => [p.id, p]));
    const changes = [
      ...add.map((id) => ({ id, isMainContact: true })),
      ...remove.map((id) => ({ id, isMainContact: false })),
    ];
    for (const { id, isMainContact } of changes) {
      const person = byId.get(id);
      if (person) await crmStore.savePerson({ ...person, isMainContact }, ['isMainContact']);
    }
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
    setMainContacts,
  };
};
