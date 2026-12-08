import type { Project, ProjectStatus, Quote, Person } from '@/types';
import { calculateApprovedProjectBudget } from '@/utils/project';

export type PipelineOutcome = 'open' | 'won' | 'lost';

/** Project statuses that mean the work is still being pursued (not yet won or lost). */
export const PIPELINE_STATUSES: readonly ProjectStatus[] = ['Lead', 'Quoting', 'With Client'];

/**
 * Classifies a project as still being pursued, won (active or completed) or lost (lost or cancelled).
 */
export const projectOutcome = (
  project: Pick<Project, 'status' | 'closureType'>,
): PipelineOutcome => {
  if (PIPELINE_STATUSES.includes(project.status)) return 'open';
  return project.closureType === 'Lost' || project.closureType === 'Cancelled' ? 'lost' : 'won';
};

/**
 * Flags projects still being pursued that hang on one relationship or none.
 */
export const isSingleThreaded = (project: Project, people: Map<string, Person>): boolean => {
  if (projectOutcome(project) !== 'open') return false;
  const active = (project.personIds ?? []).filter((id) => {
    const person = people.get(id);
    return person ? !person.archived : false;
  });
  return active.length <= 1;
};

/**
 * Sums the approved quote value of the project.
 */
export const projectRevenue = (project: Project, quotes: Quote[]): number =>
  calculateApprovedProjectBudget(quotes.filter((q) => q.projectId === project.id));
