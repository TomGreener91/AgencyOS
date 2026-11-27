import type { ConfigItem, Engagement, Opportunity, Stakeholder } from '@/types';
import type { FilterSchema } from '@/utils/filters';
import { isInfluenced, isSingleThreaded, stageCategory } from '@/utils/opportunities';
import { descendantIdsOf, pathOf, type OrgIndex } from '@/utils/orgTree';
import { normaliseSearchText } from '@/utils/text';

export type OpportunityFilters = {
  q: string;
  scope: string;
  subUnits: boolean;
  stageIds: string[];
  categories: string[];
  strategicValues: string[];
  minValueScore: string;
  leadIds: string[];
  sectorIds: string[];
  marketIds: string[];
  regionIds: string[];
  tagIds: string[];
  influenced: boolean;
  singleThreaded: boolean;
  minEstimated: string;
  maxEstimated: string;
  archived: boolean;
};

export const OPPORTUNITY_FILTER_SCHEMA: FilterSchema<OpportunityFilters> = {
  q: 'string',
  scope: 'string',
  subUnits: 'boolean',
  stageIds: 'string[]',
  categories: 'string[]',
  strategicValues: 'string[]',
  minValueScore: 'string',
  leadIds: 'string[]',
  sectorIds: 'string[]',
  marketIds: 'string[]',
  regionIds: 'string[]',
  tagIds: 'string[]',
  influenced: 'boolean',
  singleThreaded: 'boolean',
  minEstimated: 'string',
  maxEstimated: 'string',
  archived: 'boolean',
};

export const OPPORTUNITY_FILTER_DEFAULTS: Partial<OpportunityFilters> = { subUnits: true };

export type OpportunityFilterContext = {
  index: OrgIndex;
  stages: Map<string, ConfigItem>;
  stakeholders: Map<string, Stakeholder>;
  engagements: Engagement[];
};

const toNumber = (raw?: string): number | undefined => {
  if (raw === undefined || raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
};

const anyOf = (wanted: string[] | undefined, value: string | undefined): boolean =>
  !wanted?.length || (value !== undefined && wanted.includes(value));

/**
 * Filters opportunities: OR within a field, AND across fields; archived ones are hidden by default.
 */
export const filterOpportunities = (
  list: Opportunity[],
  f: Partial<OpportunityFilters>,
  ctx: OpportunityFilterContext,
): Opportunity[] => {
  const scope = f.scope
    ? f.subUnits === false
      ? new Set([f.scope])
      : descendantIdsOf(f.scope, ctx.index, { includeArchived: true })
    : null;
  const minEstimated = toNumber(f.minEstimated);
  const maxEstimated = toNumber(f.maxEstimated);
  const minScore = toNumber(f.minValueScore);
  const q = normaliseSearchText(f.q ?? '');

  return list.filter((o) => {
    if (o.archived && !f.archived) return false;
    if (scope && !(o.clientId && scope.has(o.clientId))) return false;
    if (!anyOf(f.stageIds, o.stageId)) return false;
    if (!anyOf(f.categories, stageCategory(o.stageId, ctx.stages))) return false;
    if (!anyOf(f.strategicValues, o.strategicValue)) return false;
    if (minScore !== undefined && (o.valueScore ?? -Infinity) < minScore) return false;
    if (!anyOf(f.leadIds, o.leadStaffId)) return false;
    if (!anyOf(f.sectorIds, o.sectorId)) return false;
    if (!anyOf(f.marketIds, o.marketId)) return false;
    if (!anyOf(f.regionIds, o.regionId)) return false;
    if (f.tagIds?.length && !o.tagIds.some((t) => f.tagIds?.includes(t))) return false;
    if (f.influenced && !isInfluenced(o, ctx.engagements)) return false;
    if (f.singleThreaded && !isSingleThreaded(o, ctx.stages, ctx.stakeholders)) return false;
    if (minEstimated !== undefined || maxEstimated !== undefined) {
      if (o.estimatedValue === undefined) return false;
      if (minEstimated !== undefined && o.estimatedValue < minEstimated) return false;
      if (maxEstimated !== undefined && o.estimatedValue > maxEstimated) return false;
    }
    if (q) {
      const haystack = normaliseSearchText(
        [o.name, o.externalRef, o.clientId ? pathOf(o.clientId, ctx.index) : ''].join(' '),
      );
      if (!q.split(' ').every((t) => haystack.includes(t))) return false;
    }
    return true;
  });
};
