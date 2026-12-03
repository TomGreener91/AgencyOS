import { ApiRequestError, apiGet, apiSend } from '@/services/api.service';
import type { Project, ProjectExpense, ProjectStatus } from '@/types';

const NOT_FOUND = 404;

const address = (id: string): string => `/projects/${encodeURIComponent(id)}`;

/** Lists every project, with `influenced` and `approvedRevenue` computed in Postgres. */
export const getProjects = async (): Promise<Project[]> =>
  (await apiGet<{ projects: Project[] }>('/projects')).projects;

/** Lists the projects of one organisation. */
export const getProjectsByOrganisation = async (organisationId: string): Promise<Project[]> =>
  (await apiGet<{ projects: Project[] }>('/projects', { organisationId })).projects;

/** Reads one project; undefined when it doesn't exist. */
export const getProjectById = async (id: string): Promise<Project | undefined> => {
  try {
    return (await apiGet<{ project: Project }>(address(id))).project;
  } catch (err: unknown) {
    if (err instanceof ApiRequestError && err.status === NOT_FOUND) return undefined;
    throw err;
  }
};

/** Creates a project, with any relationship fields it carries, and returns the stored record. */
export const addProject = async (project: Project): Promise<Project> =>
  (await apiSend<{ project: Project }>('POST', '/projects', { project })).project;

/** Saves a project's delivery fields and returns the stored record. */
export const saveProject = async (project: Project): Promise<Project> =>
  (await apiSend<{ project: Project }>('PUT', address(project.id), { project })).project;

/** Moves a project to a new status and returns the stored record. */
export const saveProjectStatus = async (id: string, status: ProjectStatus): Promise<Project> =>
  (await apiSend<{ project: Project }>('PUT', `${address(id)}/status`, { status })).project;

/** Saves a project's briefing or closeout notes without touching its other fields. */
export const saveProjectNotes = async (
  id: string,
  kind: 'briefing' | 'closeout',
  notes: string,
): Promise<void> => {
  await apiSend<{ project: Project }>('PUT', `${address(id)}/notes`, { kind, notes });
};

/** Lists the actual expenses logged against a project. */
export const getProjectExpenses = async (projectId: string): Promise<ProjectExpense[]> =>
  (await apiGet<{ expenses: ProjectExpense[] }>(`${address(projectId)}/expenses`)).expenses;

/** Logs an expense against its project. */
export const addProjectExpense = async (expense: ProjectExpense): Promise<ProjectExpense> => {
  await apiSend<void>('POST', `${address(expense.projectId)}/expenses`, { expense });
  return expense;
};

/** Removes an expense from a project. */
export const deleteProjectExpense = async (projectId: string, id: string): Promise<void> => {
  await apiSend<void>('DELETE', `${address(projectId)}/expenses/${encodeURIComponent(id)}`);
};
