import { computed, onMounted, ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Client, Project, ProjectStatus, Quote } from '@/types';
import { parseLocalDate } from '@/utils/date';
import { logger } from '@/utils/logger';
import { calculateApprovedProjectBudget } from '@/utils/project';

const STATUS_PRIORITY: Record<ProjectStatus, number> = {
  Active: 1,
  'With Client': 2,
  Quoting: 3,
  Lead: 4,
  Closed: 5,
};

/**
 * Manages project portfolio listing, status filtering, sorting, and new project creation.
 */
export const useProjects = () => {
  const authStore = useAuthStore();
  const toastStore = useToastStore();

  const projects = ref<Project[]>([]);
  const clients = ref<Client[]>([]);
  const quotes = ref<Quote[]>([]);
  const loading = ref(true);
  const searchTerm = ref('');
  const statusFilter = ref<'All' | ProjectStatus>('All');

  const canCreateProject = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'create_project') ||
      authStore.hasAccess('projects', 'edit'),
  );

  const clientLookup = computed(() => new Map(clients.value.map((c) => [c.id, c])));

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

  const filteredProjects = computed(() => {
    const q = searchTerm.value.trim().toLowerCase();
    return projects.value
      .filter((project) => {
        if (statusFilter.value !== 'All' && project.status !== statusFilter.value) {
          return false;
        }
        if (!q) return true;
        const clientName = clientLookup.value.get(project.clientId)?.name ?? '';
        return project.name.toLowerCase().includes(q) || clientName.toLowerCase().includes(q);
      })
      .sort((a, b) => {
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
      const [loadedProjects, loadedClients, loadedQuotes] = await Promise.all([
        dataService.getProjects(),
        dataService.getClients(),
        dataService.getQuotesByProject('all'),
      ]);
      projects.value = loadedProjects;
      clients.value = loadedClients;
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
  };

  return {
    clients,
    clientLookup,
    filteredProjects,
    loading,
    searchTerm,
    statusFilter,
    canCreateProject,
    getProjectBudget,
    addProject,
    clearFilters,
  };
};
