import type { Project, Person } from '@/types';
import { ancestorsOf, descendantIdsOf, type OrgIndex } from '@/utils/orgTree';
import { projectOutcome } from '@/utils/pipeline';
import { levelKey } from '@/utils/levels';
import { isProjectInPeriod } from '@/utils/project';

export type RollupData = {
  index: OrgIndex;
  people: Person[];
  projects: Project[];
};

/** Activity counts for a roll-up, counted on the server. */
export type RollupActivity = { touchpointsInPeriod: number; overdueNextSteps: number };

export type OrgRollup = {
  unitIds: Set<string>;
  /** Approved revenue of projects dated within the period. */
  revenue: number;
  revenueAllTime: number;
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
  opts: {
    includeDescendants: boolean;
    activity?: RollupActivity;
    /** Inclusive yyyy-mm-dd period for revenue; without it revenue is all-time. */
    period?: { from: string; to: string };
  },
): OrgRollup => {
  const unitIds = opts.includeDescendants ? descendantIdsOf(unitId, data.index) : new Set([unitId]);
  const people = data.people.filter((s) => !s.archived && unitIds.has(s.organisationId));

  const projects = data.projects.filter((p) => unitIds.has(p.organisationId));
  const revenueOf = (list: Project[]): number =>
    list.reduce((sum, p) => sum + (p.approvedRevenue ?? 0), 0);
  const revenueAllTime = revenueOf(projects);
  const period = opts.period;
  const revenue = period
    ? revenueOf(projects.filter((p) => isProjectInPeriod(p, period)))
    : revenueAllTime;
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
        return people.some((p) => subtree.has(p.organisationId));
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
    revenueAllTime,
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
  for (const person of data.people) {
    if (person.archived) continue;
    for (const id of chainOf(person.organisationId)) {
      const entry = result.get(id);
      if (!entry) continue;
      entry.people += 1;
      entry.lastTouchedAt = latest(entry.lastTouchedAt, person.lastTouchpointAt);
    }
  }
  for (const p of data.projects) {
    if (projectOutcome(p) !== 'open') continue;
    for (const id of chainOf(p.organisationId)) {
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
