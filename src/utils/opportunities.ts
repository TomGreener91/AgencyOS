import type { ConfigItem, Engagement, Opportunity, Quote, Stakeholder } from '@/types';
import { calculateApprovedProjectBudget } from '@/utils/project';

export type OpportunityCategory = 'open' | 'won' | 'lost';

/**
 * Resolves the fixed category behind a configurable opportunity stage (unknown stages count as open).
 */
export const stageCategory = (
  stageId: string,
  stages: Map<string, ConfigItem>,
): OpportunityCategory => {
  const category = stages.get(stageId)?.category;
  return category === 'won' || category === 'lost' ? category : 'open';
};

/**
 * An opportunity is influenced when we logged a touchpoint with one of its people on or before getting involved.
 */
export const isInfluenced = (opp: Opportunity, engagements: Engagement[]): boolean => {
  if (!opp.involvedAt) return false;
  const people = new Set(opp.stakeholderIds);
  if (people.size === 0) return false;
  return engagements.some(
    (e) =>
      e.date <= (opp.involvedAt as string) && (e.stakeholderIds ?? []).some((id) => people.has(id)),
  );
};

/**
 * Flags open opportunities that hang on one relationship or none.
 */
export const isSingleThreaded = (
  opp: Opportunity,
  stages: Map<string, ConfigItem>,
  stakeholders: Map<string, Stakeholder>,
): boolean => {
  if (stageCategory(opp.stageId, stages) !== 'open') return false;
  const active = opp.stakeholderIds.filter((id) => {
    const person = stakeholders.get(id);
    return person ? !person.archived : false;
  });
  return active.length <= 1;
};

/**
 * Sums the approved quote value of every project linked to the opportunity.
 */
export const opportunityRevenue = (opp: Opportunity, quotes: Quote[]): number =>
  opp.projectIds.reduce(
    (sum, projectId) =>
      sum + calculateApprovedProjectBudget(quotes.filter((q) => q.projectId === projectId)),
    0,
  );
