import { computed, onMounted, ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Client, Project, ProjectStatus, Quote } from '@/types';
import { parseLocalDate } from '@/utils/date';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { calculateApprovedProjectBudget } from '@/utils/project';

export interface NewProjectPayload {
  name: string;
  clientId: string;
  description: string;
  startDate: string;
  dueDate: string;
  estimatedBudgetValue: number;
  defaultUpliftMultiplier: number;
  color: string;
  isExternal: boolean;
}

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
  const processing = ref(false);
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
   * Validates and creates a new project in the Lead stage.
   */
  const createProject = async (
    payload: NewProjectPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canCreateProject.value) {
      return { ok: false, error: 'You do not have permission to create projects.' };
    }
    if (processing.value) {
      return { ok: false, error: 'Another operation is in progress.' };
    }
    if (!payload.name.trim()) {
      return { ok: false, error: 'Project name is required.' };
    }
    if (!payload.clientId) {
      return { ok: false, error: 'Please select a client.' };
    }
    if (!payload.startDate) {
      return { ok: false, error: 'Start date is required.' };
    }

    processing.value = true;
    try {
      const budget = Number.isFinite(payload.estimatedBudgetValue)
        ? Math.max(0, payload.estimatedBudgetValue)
        : 0;
      const uplift =
        Number.isFinite(payload.defaultUpliftMultiplier) && payload.defaultUpliftMultiplier >= 1
          ? payload.defaultUpliftMultiplier
          : 1.6;

      const created: Project = {
        id: createEntityId('prj'),
        clientId: payload.clientId,
        name: payload.name.trim(),
        description: payload.description.trim(),
        status: 'Lead',
        startDate: payload.startDate,
        dueDate: payload.dueDate || '',
        estimatedBudgetValue: budget,
        defaultUpliftMultiplier: uplift,
        color: payload.color || '#3b82f6',
        isExternal: payload.isExternal,
      };
      await dataService.addProject(created);
      projects.value = [created, ...projects.value];
      toastStore.success(`Launched project "${created.name}".`);
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to create project:', err);
      return { ok: false, error: 'Unable to create project. Please try again.' };
    } finally {
      processing.value = false;
    }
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
    processing,
    searchTerm,
    statusFilter,
    canCreateProject,
    getProjectBudget,
    createProject,
    clearFilters,
  };
};
