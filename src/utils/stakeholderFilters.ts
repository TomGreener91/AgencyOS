import type { CrmSettings, Stakeholder } from '@/types';
import { isInactive, isOverdue } from '@/utils/cadence';
import type { FilterSchema } from '@/utils/filters';
import { descendantIdsOf, pathOf, resolveRelationship, type OrgIndex } from '@/utils/orgTree';
import { isRescoreDue, tierKeyFor } from '@/utils/scoring';
import { normaliseSearchText } from '@/utils/text';

export type StakeholderFilters = {
  q: string;
  scope: string;
  subUnits: boolean;
  relationship: string;
  mainOnly: boolean;
  ownerIds: string[];
  sectorIds: string[];
  marketIds: string[];
  regionIds: string[];
  archetypeIds: string[];
  leadershipLevelIds: string[];
  stageIds: string[];
  tierIds: string[];
  tagIds: string[];
  overdue: boolean;
  inactive: boolean;
  rescore: boolean;
  archived: boolean;
};

export const STAKEHOLDER_FILTER_SCHEMA: FilterSchema<StakeholderFilters> = {
  q: 'string',
  scope: 'string',
  subUnits: 'boolean',
  relationship: 'string',
  mainOnly: 'boolean',
  ownerIds: 'string[]',
  sectorIds: 'string[]',
  marketIds: 'string[]',
  regionIds: 'string[]',
  archetypeIds: 'string[]',
  leadershipLevelIds: 'string[]',
  stageIds: 'string[]',
  tierIds: 'string[]',
  tagIds: 'string[]',
  overdue: 'boolean',
  inactive: 'boolean',
  rescore: 'boolean',
  archived: 'boolean',
};

export const STAKEHOLDER_FILTER_DEFAULTS: Partial<StakeholderFilters> = { subUnits: true };

export type StakeholderFilterContext = {
  index: OrgIndex;
  settings: CrmSettings;
  now: Date;
  tierDimensionId?: string;
};

const anyOf = (wanted: string[] | undefined, value: string | undefined): boolean =>
  !wanted?.length || (value !== undefined && wanted.includes(value));

const overlaps = (wanted: string[] | undefined, values: string[]): boolean =>
  !wanted?.length || values.some((v) => wanted.includes(v));

/**
 * Applies list filters to people: OR within a field, AND across fields; archived people are hidden by default.
 */
export const filterStakeholders = (
  list: Stakeholder[],
  f: Partial<StakeholderFilters>,
  ctx: StakeholderFilterContext,
): Stakeholder[] => {
  const scope = f.scope
    ? f.subUnits === false
      ? new Set([f.scope])
      : descendantIdsOf(f.scope, ctx.index, { includeArchived: true })
    : null;
  const q = normaliseSearchText(f.q ?? '');

  return list.filter((s) => {
    if (s.archived && !f.archived) return false;
    if (scope && !scope.has(s.clientId)) return false;
    if (f.relationship && resolveRelationship(s.clientId, ctx.index) !== f.relationship)
      return false;
    if (f.mainOnly && !s.isMainContact) return false;
    if (!anyOf(f.ownerIds, s.ownerId)) return false;
    if (!overlaps(f.sectorIds, s.sectorIds)) return false;
    if (!anyOf(f.marketIds, s.marketId)) return false;
    if (!anyOf(f.regionIds, s.regionId)) return false;
    if (!anyOf(f.archetypeIds, s.archetypeId)) return false;
    if (!anyOf(f.leadershipLevelIds, s.leadershipLevelId)) return false;
    if (!anyOf(f.stageIds, s.journeyStageId)) return false;
    if (!anyOf(f.tierIds, tierKeyFor(s.latestScore, ctx.tierDimensionId))) return false;
    if (!overlaps(f.tagIds, s.tagIds)) return false;
    if (f.overdue && !isOverdue(s.nextStepDueAt, ctx.now)) return false;
    if (f.inactive && !isInactive(s, ctx.settings, ctx.now)) return false;
    if (f.rescore && !isRescoreDue(s.latestScore, ctx.settings.rescoreAfterDays, ctx.now))
      return false;
    if (q) {
      const haystack = normaliseSearchText(
        [s.fullName, s.jobTitle, s.email, pathOf(s.clientId, ctx.index)].filter(Boolean).join(' '),
      );
      if (!q.split(' ').every((token) => haystack.includes(token))) return false;
    }
    return true;
  });
};
