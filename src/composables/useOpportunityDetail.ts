import { storeToRefs } from 'pinia';
import { computed, type Ref } from 'vue';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import type { Project, Stakeholder } from '@/types';
import {
  isInfluenced,
  isSingleThreaded,
  opportunityRevenue,
  stageCategory,
} from '@/utils/opportunities';
import { calculateApprovedProjectBudget } from '@/utils/project';

/**
 * Drives the opportunity page: the record, its people, touchpoints, linked projects and risk flags.
 */
export const useOpportunityDetail = (id: Ref<string>) => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const authStore = useAuthStore();
  const { opportunityLookup, stakeholderLookup, engagements, projects, quotes } =
    storeToRefs(crmStore);

  const opportunity = computed(() => opportunityLookup.value.get(id.value));
  const stakeholders = computed(() =>
    (opportunity.value?.stakeholderIds ?? [])
      .map((sid) => stakeholderLookup.value.get(sid))
      .filter((s): s is Stakeholder => Boolean(s)),
  );
  const touchpoints = computed(() => {
    const o = opportunity.value;
    if (!o) return [];
    const people = new Set(o.stakeholderIds);
    return engagements.value
      .filter(
        (e) =>
          e.opportunityIds?.includes(o.id) || (e.stakeholderIds ?? []).some((p) => people.has(p)),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  });
  const linkedProjects = computed<Array<Project & { revenue: number }>>(() =>
    projects.value
      .filter((p) => opportunity.value?.projectIds.includes(p.id))
      .map((p) => ({
        ...p,
        revenue: calculateApprovedProjectBudget(quotes.value.filter((q) => q.projectId === p.id)),
      })),
  );
  const revenue = computed(() =>
    opportunity.value ? opportunityRevenue(opportunity.value, quotes.value) : 0,
  );
  const influenced = computed(() =>
    opportunity.value ? isInfluenced(opportunity.value, engagements.value) : false,
  );
  const singleThreaded = computed(() =>
    opportunity.value
      ? isSingleThreaded(
          opportunity.value,
          configLists.lookup('opportunityStages'),
          stakeholderLookup.value,
        )
      : false,
  );
  const category = computed(() =>
    opportunity.value
      ? stageCategory(opportunity.value.stageId, configLists.lookup('opportunityStages'))
      : 'open',
  );
  const canEdit = computed(
    () => authStore.hasAccess('crm', 'edit_client') || authStore.hasAccess('crm', 'create_client'),
  );
  const canCreateProject = computed(() => Boolean(opportunity.value?.clientId));

  /**
   * Links a newly created project to the opportunity.
   */
  const linkProject = async (projectId: string): Promise<void> => {
    const o = opportunity.value;
    if (!o || o.projectIds.includes(projectId)) return;
    await crmStore.saveOpportunity({ ...o, projectIds: [...o.projectIds, projectId] });
  };

  /**
   * Archives or restores the opportunity; linked people, touchpoints and projects are kept.
   */
  const toggleArchived = async (): Promise<void> => {
    const o = opportunity.value;
    if (o) await crmStore.saveOpportunity({ ...o, archived: !o.archived });
  };

  return {
    opportunity,
    stakeholders,
    touchpoints,
    linkedProjects,
    revenue,
    influenced,
    singleThreaded,
    category,
    canEdit,
    canCreateProject,
    linkProject,
    toggleArchived,
  };
};
