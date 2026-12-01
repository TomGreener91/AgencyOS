import type { ActionItem, Engagement, Project, Stakeholder } from '@/types';
import { ancestorsOf, descendantIdsOf, type OrgIndex } from '@/utils/orgTree';
import { projectOutcome } from '@/utils/pipeline';
import { levelKey } from '@/utils/levels';

export type RollupData = {
  index: OrgIndex;
  stakeholders: Stakeholder[];
  /** Still passed by Insights until the activity arrays go; the roll-ups don't read it. */
  engagements?: Engagement[];
  /** Still passed by Insights until the activity arrays go; the roll-ups don't read it. */
  actions?: ActionItem[];
  projects: Project[];
};

/** Activity counts for a roll-up, counted on the server. */
export type RollupActivity = { touchpointsInPeriod: number; overdueNextSteps: number };

export type OrgRollup = {
  unitIds: Set<string>;
  revenue: number;
  openPipelineCount: number;
  pipelineValue: number;
  influencedCount: number;
  peopleCount: number;
  mainContactIds: string[];
  peopleByRelationship: Record<string, number>;
  peopleByImportance: Record<string, number>;
  coverage: { covered: number; total: number } | null;
  touchpointsInPeriod: number;
  lastTouchedAt?: string;
  overdueNextSteps: number;
  ownerIds: string[];
};

const bump = (record: Record<string, number>, key: string): void => {
  record[key] = (record[key] ?? 0) + 1;
};

const latest = (a: string | undefined, b: string | undefined): string | undefined =>
  !a ? b : !b ? a : a > b ? a : b;

/**
 * Aggregates money, pipeline, people, coverage and activity for a unit, optionally including its sub-units.
 */
export const computeOrgRollup = (
  unitId: string,
  data: RollupData,
  opts: { includeDescendants: boolean; activity?: RollupActivity },
): OrgRollup => {
  const unitIds = opts.includeDescendants ? descendantIdsOf(unitId, data.index) : new Set([unitId]);
  const people = data.stakeholders.filter((s) => !s.archived && unitIds.has(s.clientId));

  const projects = data.projects.filter((p) => unitIds.has(p.clientId));
  const revenue = projects.reduce((sum, p) => sum + (p.approvedRevenue ?? 0), 0);
  const open = projects.filter((p) => projectOutcome(p) === 'open');

  const peopleByRelationship: Record<string, number> = {};
  const peopleByImportance: Record<string, number> = {};
  for (const person of people) {
    bump(peopleByRelationship, levelKey(person.relationshipLevel));
    bump(peopleByImportance, levelKey(person.importanceLevel));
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

  const lastTouchedAt = [
    ...[...unitIds].map((id) => data.index.byId.get(id)?.lastTouchpointAt),
    ...people.map((p) => p.lastTouchpointAt),
  ].reduce<string | undefined>(latest, undefined);

  return {
    unitIds,
    revenue,
    openPipelineCount: open.length,
    pipelineValue: open.reduce((sum, p) => sum + (p.estimatedBudgetValue ?? 0), 0),
    influencedCount: projects.filter((p) => p.influenced).length,
    peopleCount: people.length,
    mainContactIds: people
      .filter((p) => p.isMainContact)
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((p) => p.id),
    peopleByRelationship,
    peopleByImportance,
    coverage,
    touchpointsInPeriod: opts.activity?.touchpointsInPeriod ?? 0,
    lastTouchedAt,
    overdueNextSteps: opts.activity?.overdueNextSteps ?? 0,
    ownerIds: [
      ...new Set(people.map((p) => p.ownerId).filter((id): id is string => Boolean(id))),
    ].sort(),
  };
};

/**
 * Computes subtree-inclusive people, projects-being-pursued and last-touch counts for every unit in one pass.
 */
export const countsByUnit = (
  data: RollupData,
): Map<string, { people: number; openPipeline: number; lastTouchedAt?: string }> => {
  const result = new Map<
    string,
    { people: number; openPipeline: number; lastTouchedAt?: string }
  >();
  for (const id of data.index.byId.keys()) result.set(id, { people: 0, openPipeline: 0 });

  const chainOf = (unitId: string): string[] =>
    data.index.byId.has(unitId)
      ? [unitId, ...ancestorsOf(unitId, data.index).map((a) => a.id)]
      : [];

  for (const unit of data.index.byId.values()) {
    if (!unit.lastTouchpointAt) continue;
    for (const id of chainOf(unit.id)) {
      const entry = result.get(id);
      if (entry) entry.lastTouchedAt = latest(entry.lastTouchedAt, unit.lastTouchpointAt);
    }
  }
  for (const person of data.stakeholders) {
    if (person.archived) continue;
    for (const id of chainOf(person.clientId)) {
      const entry = result.get(id);
      if (!entry) continue;
      entry.people += 1;
      entry.lastTouchedAt = latest(entry.lastTouchedAt, person.lastTouchpointAt);
    }
  }
  for (const p of data.projects) {
    if (projectOutcome(p) !== 'open') continue;
    for (const id of chainOf(p.clientId)) {
      const entry = result.get(id);
      if (entry) entry.openPipeline += 1;
    }
  }
  for (const [id, entry] of result) {
    if (!entry.lastTouchedAt)
      result.set(id, { people: entry.people, openPipeline: entry.openPipeline });
  }
  return result;
};
