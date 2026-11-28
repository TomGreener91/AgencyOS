import type { Engagement, Project, ProjectStatus, Quote, Stakeholder } from '@/types';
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
 * A project is influenced when we logged a touchpoint with one of its people on or before getting involved.
 */
export const isInfluenced = (project: Project, engagements: Engagement[]): boolean => {
  const involvedAt = project.involvedAt;
  if (!involvedAt) return false;
  const people = new Set(project.stakeholderIds ?? []);
  if (people.size === 0) return false;
  return engagements.some(
    (e) => e.date <= involvedAt && (e.stakeholderIds ?? []).some((id) => people.has(id)),
  );
};

/**
 * Flags projects still being pursued that hang on one relationship or none.
 */
export const isSingleThreaded = (
  project: Project,
  stakeholders: Map<string, Stakeholder>,
): boolean => {
  if (projectOutcome(project) !== 'open') return false;
  const active = (project.stakeholderIds ?? []).filter((id) => {
    const person = stakeholders.get(id);
    return person ? !person.archived : false;
  });
  return active.length <= 1;
};

/**
 * Sums the approved quote value of the project.
 */
export const projectRevenue = (project: Project, quotes: Quote[]): number =>
  calculateApprovedProjectBudget(quotes.filter((q) => q.projectId === project.id));
