import type { ConfigItem, Engagement, Opportunity, Project, Quote, Stakeholder } from '@/types';
import { isOverdue } from '@/utils/cadence';
import { parseLocalDate } from '@/utils/date';
import { isInfluenced, stageCategory } from '@/utils/opportunities';
import { ancestorsOf, descendantIdsOf, type OrgIndex } from '@/utils/orgTree';
import { calculateApprovedProjectBudget } from '@/utils/project';

export type RollupData = {
  index: OrgIndex;
  stakeholders: Stakeholder[];
  opportunities: Opportunity[];
  engagements: Engagement[];
  projects: Project[];
  quotes: Quote[];
  opportunityStages: Map<string, ConfigItem>;
  tierDimensionId?: string;
};

export type OrgRollup = {
  unitIds: Set<string>;
  revenue: number;
  openOpportunityCount: number;
  pipelineValue: number;
  influencedCount: number;
  peopleCount: number;
  mainContactIds: string[];
  peopleByStage: Record<string, number>;
  peopleByTier: Record<string, number>;
  coverage: { covered: number; total: number } | null;
  touchpointsInPeriod: number;
  lastTouchedAt?: string;
  overdueNextSteps: number;
  ownerIds: string[];
};

const bump = (record: Record<string, number>, key: string): void => {
  record[key] = (record[key] ?? 0) + 1;
};

const tierKey = (person: Stakeholder, dimensionId?: string): string => {
  const tiers = person.latestScore?.tierIds ?? {};
  const value = dimensionId ? tiers[dimensionId] : Object.values(tiers)[0];
  return value ?? 'unscored';
};

const inPeriod = (date: string, period?: { start: Date; end: Date }): boolean => {
  if (!period) return true;
  const d = parseLocalDate(date);
  return d >= period.start && d <= period.end;
};

const latest = (a: string | undefined, b: string | undefined): string | undefined =>
  !a ? b : !b ? a : a > b ? a : b;

/**
 * Aggregates money, pipeline, people, coverage and activity for a unit, optionally including its sub-units.
 */
export const computeOrgRollup = (
  unitId: string,
  data: RollupData,
  opts: { includeDescendants: boolean; period?: { start: Date; end: Date }; now: Date },
): OrgRollup => {
  const unitIds = opts.includeDescendants ? descendantIdsOf(unitId, data.index) : new Set([unitId]);
  const people = data.stakeholders.filter((s) => !s.archived && unitIds.has(s.clientId));
  const personIds = new Set(people.map((p) => p.id));

  const projectIds = new Set(data.projects.filter((p) => unitIds.has(p.clientId)).map((p) => p.id));
  const revenue = [...projectIds].reduce(
    (sum, id) =>
      sum + calculateApprovedProjectBudget(data.quotes.filter((q) => q.projectId === id)),
    0,
  );

  const opps = data.opportunities.filter(
    (o) => !o.archived && o.clientId && unitIds.has(o.clientId),
  );
  const open = opps.filter((o) => stageCategory(o.stageId, data.opportunityStages) === 'open');

  const touchpoints = data.engagements.filter(
    (e) => unitIds.has(e.clientId) || (e.stakeholderIds ?? []).some((id) => personIds.has(id)),
  );

  const peopleByStage: Record<string, number> = {};
  const peopleByTier: Record<string, number> = {};
  for (const person of people) {
    bump(peopleByStage, person.journeyStageId ?? 'none');
    bump(peopleByTier, tierKey(person, data.tierDimensionId));
  }

  let coverage: OrgRollup['coverage'] = null;
  if (opts.includeDescendants) {
    const subUnits = [...unitIds].filter((id) => id !== unitId);
    if (subUnits.length) {
      const covered = subUnits.filter((id) => {
        const subtree = descendantIdsOf(id, data.index);
        return people.some((p) => subtree.has(p.clientId));
      }).length;
      coverage = { covered, total: subUnits.length };
    }
  }

  const lastTouchedAt = touchpoints.reduce<string | undefined>(
    (acc, e) => latest(acc, e.date),
    people.reduce<string | undefined>((acc, p) => latest(acc, p.lastTouchpointAt), undefined),
  );

  const overdueNextSteps =
    touchpoints.filter(
      (e) => e.nextStep && !e.nextStep.completedAt && isOverdue(e.nextStep.dueDate, opts.now),
    ).length +
    opps.filter(
      (o) => o.nextStep && !o.nextStep.completedAt && isOverdue(o.nextStep.dueDate, opts.now),
    ).length;

  return {
    unitIds,
    revenue,
    openOpportunityCount: open.length,
    pipelineValue: open.reduce((sum, o) => sum + (o.estimatedValue ?? 0), 0),
    influencedCount: opps.filter((o) => isInfluenced(o, data.engagements)).length,
    peopleCount: people.length,
    mainContactIds: people
      .filter((p) => p.isMainContact)
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((p) => p.id),
    peopleByStage,
    peopleByTier,
    coverage,
    touchpointsInPeriod: touchpoints.filter((e) => inPeriod(e.date, opts.period)).length,
    lastTouchedAt,
    overdueNextSteps,
    ownerIds: [
      ...new Set(people.map((p) => p.ownerId).filter((id): id is string => Boolean(id))),
    ].sort(),
  };
};

/**
 * Computes subtree-inclusive people, open opportunity and last-touch counts for every unit in one pass.
 */
export const countsByUnit = (
  data: RollupData,
): Map<string, { people: number; openOpportunities: number; lastTouchedAt?: string }> => {
  const result = new Map<
    string,
    { people: number; openOpportunities: number; lastTouchedAt?: string }
  >();
  for (const id of data.index.byId.keys()) result.set(id, { people: 0, openOpportunities: 0 });

  const chainOf = (unitId: string): string[] =>
    data.index.byId.has(unitId)
      ? [unitId, ...ancestorsOf(unitId, data.index).map((a) => a.id)]
      : [];

  for (const person of data.stakeholders) {
    if (person.archived) continue;
    for (const id of chainOf(person.clientId)) {
      const entry = result.get(id);
      if (!entry) continue;
      entry.people += 1;
      entry.lastTouchedAt = latest(entry.lastTouchedAt, person.lastTouchpointAt);
    }
  }
  for (const e of data.engagements) {
    for (const id of chainOf(e.clientId)) {
      const entry = result.get(id);
      if (entry) entry.lastTouchedAt = latest(entry.lastTouchedAt, e.date);
    }
  }
  for (const o of data.opportunities) {
    if (o.archived || !o.clientId) continue;
    if (stageCategory(o.stageId, data.opportunityStages) !== 'open') continue;
    for (const id of chainOf(o.clientId)) {
      const entry = result.get(id);
      if (entry) entry.openOpportunities += 1;
    }
  }
  for (const [id, entry] of result) {
    if (!entry.lastTouchedAt)
      result.set(id, { people: entry.people, openOpportunities: entry.openOpportunities });
  }
  return result;
};
