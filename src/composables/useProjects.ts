import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { PAGE_SIZE, usePagination } from '@/composables/usePagination';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useToastStore } from '@/stores/toast.store';
import type { Organisation, Project, ProjectStatus, Quote } from '@/types';
import { parseLocalDate } from '@/utils/date';
import { logger } from '@/utils/logger';
import { buildOrgIndex, pathOf } from '@/utils/orgTree';
import { filterPipeline, type PipelineFilters } from '@/utils/pipelineFilters';
import { calculateApprovedProjectBudget } from '@/utils/project';
import { normaliseSearchText } from '@/utils/text';

const STATUS_PRIORITY: Record<ProjectStatus, number> = {
  Active: 1,
  'With Client': 2,
  Quoting: 3,
  Lead: 4,
  Closed: 5,
};

/**
 * Manages project portfolio listing, status and relationship (pipeline) filtering, sorting, and new project creation.
 */
export const useProjects = () => {
  const authStore = useAuthStore();
  const toastStore = useToastStore();

  const projects = ref<Project[]>([]);
  const organisations = ref<Organisation[]>([]);
  const quotes = ref<Quote[]>([]);
  const loading = ref(true);
  const searchTerm = ref('');
  const statusFilter = ref<'All' | ProjectStatus>('All');
  const pipelineFilters = ref<Partial<PipelineFilters>>({});
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const { personLookup } = storeToRefs(crmStore);
  const canSeeRelationships = computed(() => authStore.hasAccess('crm', 'view'));

  const canCreateProject = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'create_project') ||
      authStore.hasAccess('projects', 'edit'),
  );

  const organisationLookup = computed(() => new Map(organisations.value.map((c) => [c.id, c])));

  const quotesByProject = computed(() => {
    const grouped = new Map<string, Quote[]>();
    for (const q of quotes.value) {
      const list = grouped.get(q.projectId) ?? [];
      list.push(q);
      grouped.set(q.projectId, list);
    }
    return grouped;
  });

  const getProjectBudget = (project: Project): { value: number; isEstimated: boolean } => {
    const projectQuotes = quotesByProject.value.get(project.id) ?? [];
    const approved = calculateApprovedProjectBudget(projectQuotes);
    if (approved > 0) {
      return { value: approved, isEstimated: false };
    }
    return { value: project.estimatedBudgetValue ?? 0, isEstimated: true };
  };

  const orgIndex = computed(() => buildOrgIndex(organisations.value));

  const filteredProjects = computed(() => {
    const q = normaliseSearchText(searchTerm.value);
    const byStatus = projects.value.filter((project) => {
      if (statusFilter.value !== 'All' && project.status !== statusFilter.value) return false;
      if (!q) return true;
      const haystack = normaliseSearchText(
        `${project.name} ${pathOf(project.organisationId, orgIndex.value)}`,
      );
      return q.split(' ').every((token) => haystack.includes(token));
    });
    return filterPipeline(byStatus, pipelineFilters.value, {
      index: orgIndex.value,
      people: personLookup.value,
      fieldDefs: configLists.customFields,
    }).sort((a, b) => {
      const pDiff = (STATUS_PRIORITY[a.status] ?? 99) - (STATUS_PRIORITY[b.status] ?? 99);
      if (pDiff !== 0) return pDiff;
      const aTime = parseLocalDate(a.startDate).getTime() || 0;
      const bTime = parseLocalDate(b.startDate).getTime() || 0;
      return bTime - aTime;
    });
  });

  const loadData = async (): Promise<void> => {
    loading.value = true;
    try {
      const [loadedProjects, loadedOrganisations, loadedQuotes] = await Promise.all([
        dataService.getProjects(),
        dataService.getOrganisations(),
        dataService.getQuotesByProject('all'),
      ]);
      projects.value = loadedProjects;
      organisations.value = loadedOrganisations;
      quotes.value = loadedQuotes;
    } catch (err: unknown) {
      logger.error('Failed to load projects portfolio:', err);
      toastStore.error('Unable to load projects.');
    } finally {
      loading.value = false;
    }
  };

  onMounted(() => {
    void loadData();
    void configLists.ensureLoaded();
    if (canSeeRelationships.value) void crmStore.ensureLoaded();
  });

  /**
   * Adds a project created elsewhere (e.g. the create modal) to the top of the list.
   */
  const addProject = (project: Project): void => {
    projects.value = [project, ...projects.value];
  };

  const clearFilters = (): void => {
    searchTerm.value = '';
    statusFilter.value = 'All';
    pipelineFilters.value = {};
  };

  /** Number of relationship (pipeline) filters in use, for the Filters button badge. */
  const pipelineFilterCount = computed(
    () =>
      Object.values(pipelineFilters.value).filter((v) => (Array.isArray(v) ? v.length : Boolean(v)))
        .length,
  );

  const { page, setPage } = usePagination(filteredProjects, {
    pageSize: PAGE_SIZE.cards,
    queryKey: 'page',
    resetOn: () => JSON.stringify([searchTerm.value, statusFilter.value, pipelineFilters.value]),
  });

  return {
    page,
    setPage,
    organisations,
    organisationLookup,
    filteredProjects,
    loading,
    searchTerm,
    statusFilter,
    pipelineFilters,
    pipelineFilterCount,
    canSeeRelationships,
    orgIndex,
    canCreateProject,
    getProjectBudget,
    addProject,
    clearFilters,
  };
};
