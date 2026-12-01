import { computed, ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import { useToastStore } from '@/stores/toast.store';
import type { Project } from '@/types';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';

export interface NewProjectPayload {
  name: string;
  organisationId: string;
  description: string;
  startDate: string;
  dueDate: string;
  estimatedBudgetValue: number;
  defaultUpliftMultiplier: number;
  color: string;
  isExternal: boolean;
}

/**
 * Validates and creates Lead-stage projects against any organisation unit, keeping the CRM cache in step.
 */
export const useProjectCreate = () => {
  const authStore = useAuthStore();
  const processing = ref(false);

  const canCreateProject = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'create_project') ||
      authStore.hasAccess('projects', 'edit'),
  );

  /**
   * Validates the payload and persists a new project; returns the created project on success.
   */
  const createProject = async (
    payload: NewProjectPayload,
  ): Promise<{ ok: boolean; error?: string; project?: Project }> => {
    if (!canCreateProject.value) {
      return { ok: false, error: 'You do not have permission to create projects.' };
    }
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };
    if (!payload.name.trim()) return { ok: false, error: 'Project name is required.' };
    if (!payload.organisationId) return { ok: false, error: 'Please select an organisation.' };
    if (!payload.startDate) return { ok: false, error: 'Start date is required.' };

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
        organisationId: payload.organisationId,
        name: payload.name.trim(),
        description: payload.description.trim(),
        status: 'Lead',
        startDate: payload.startDate,
        dueDate: payload.dueDate || '',
        estimatedBudgetValue: budget,
        defaultUpliftMultiplier: uplift,
        color: payload.color || '#3b82f6',
        isExternal: payload.isExternal,
        createdAt: new Date().toISOString(),
      };
      await dataService.addProject(created);
      const crmStore = useCrmStore();
      if (crmStore.isLoaded && !crmStore.projectLookup.has(created.id)) {
        crmStore.projects = [created, ...crmStore.projects];
      }
      useToastStore().success(`Launched project "${created.name}".`);
      return { ok: true, project: created };
    } catch (err: unknown) {
      logger.error('Failed to create project:', err);
      return { ok: false, error: 'Unable to create project. Please try again.' };
    } finally {
      processing.value = false;
    }
  };

  return { processing, canCreateProject, createProject };
};
