import type { CustomFieldDefinition, Engagement, Project, Stakeholder } from '@/types';
import { matchesFieldFilters, parseFieldFilters, resolveFieldValues } from '@/utils/customFields';
import type { FilterSchema } from '@/utils/filters';
import { descendantIdsOf, pathOf, resolveInherited, type OrgIndex } from '@/utils/orgTree';
import { isInfluenced, isSingleThreaded, projectOutcome } from '@/utils/pipeline';
import { normaliseSearchText } from '@/utils/text';

export type PipelineFilters = {
  q: string;
  scope: string;
  subUnits: boolean;
  statuses: string[];
  outcomes: string[];
  strategicValues: string[];
  leadTypeIds: string[];
  leadIds: string[];
  sectorIds: string[];
  regionIds: string[];
  tagIds: string[];
  fields: string;
  influenced: boolean;
  singleThreaded: boolean;
  minEstimated: string;
  maxEstimated: string;
};

export const PIPELINE_FILTER_SCHEMA: FilterSchema<PipelineFilters> = {
  q: 'string',
  scope: 'string',
  subUnits: 'boolean',
  statuses: 'string[]',
  outcomes: 'string[]',
  strategicValues: 'string[]',
  leadTypeIds: 'string[]',
  leadIds: 'string[]',
  sectorIds: 'string[]',
  regionIds: 'string[]',
  tagIds: 'string[]',
  fields: 'string',
  influenced: 'boolean',
  singleThreaded: 'boolean',
  minEstimated: 'string',
  maxEstimated: 'string',
};

export const PIPELINE_FILTER_DEFAULTS: Partial<PipelineFilters> = { subUnits: true };

export type PipelineFilterContext = {
  index: OrgIndex;
  stakeholders: Map<string, Stakeholder>;
  engagements: Engagement[];
  fieldDefs?: CustomFieldDefinition[];
};

const toNumber = (raw?: string): number | undefined => {
  if (raw === undefined || raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
};

const anyOf = (wanted: string[] | undefined, value: string | undefined): boolean =>
  !wanted?.length || (value !== undefined && wanted.includes(value));

/**
 * Filters projects by their pursuit and relationship fields: OR within a field, AND across fields.
 */
export const filterPipeline = (
  list: Project[],
  f: Partial<PipelineFilters>,
  ctx: PipelineFilterContext,
): Project[] => {
  const scope = f.scope
    ? f.subUnits === false
      ? new Set([f.scope])
      : descendantIdsOf(f.scope, ctx.index, { includeArchived: true })
    : null;
  const minEstimated = toNumber(f.minEstimated);
  const maxEstimated = toNumber(f.maxEstimated);
  const q = normaliseSearchText(f.q ?? '');
  const fieldFilters = f.fields ? parseFieldFilters(f.fields) : null;
  const defs = new Map((ctx.fieldDefs ?? []).map((d) => [d.id, d]));
  // A project's own answer, else its organisation's (for fields that also apply to organisations).
  const valuesOf = (p: Project, fieldId: string): string[] => {
    const own = p.fields?.[fieldId] ?? [];
    const def = defs.get(fieldId);
    if (own.length || !def?.appliesTo.includes('organisation')) return own;
    return resolveFieldValues(p.clientId, def, ctx.index).values;
  };
  const inherited = (p: Project, field: 'sectorId' | 'regionId') =>
    resolveInherited(p.clientId, field, ctx.index).value;

  return list.filter((p) => {
    if (scope && !scope.has(p.clientId)) return false;
    if (!anyOf(f.statuses, p.status)) return false;
    if (!anyOf(f.outcomes, projectOutcome(p))) return false;
    if (!anyOf(f.strategicValues, p.strategicValue)) return false;
    if (!anyOf(f.leadTypeIds, p.leadTypeId)) return false;
    if (!anyOf(f.leadIds, p.leadStaffId)) return false;
    if (!anyOf(f.sectorIds, inherited(p, 'sectorId'))) return false;
    if (fieldFilters && !matchesFieldFilters((id) => valuesOf(p, id), fieldFilters)) return false;
    if (!anyOf(f.regionIds, inherited(p, 'regionId'))) return false;
    if (f.tagIds?.length && !(p.tagIds ?? []).some((t) => f.tagIds?.includes(t))) return false;
    if (f.influenced && !isInfluenced(p, ctx.engagements)) return false;
    if (f.singleThreaded && !isSingleThreaded(p, ctx.stakeholders)) return false;
    if (minEstimated !== undefined || maxEstimated !== undefined) {
      if (p.estimatedBudgetValue === undefined) return false;
      if (minEstimated !== undefined && p.estimatedBudgetValue < minEstimated) return false;
      if (maxEstimated !== undefined && p.estimatedBudgetValue > maxEstimated) return false;
    }
    if (q) {
      const haystack = normaliseSearchText(
        [p.name, p.externalRef, pathOf(p.clientId, ctx.index)].join(' '),
      );
      if (!q.split(' ').every((t) => haystack.includes(t))) return false;
    }
    return true;
  });
};
