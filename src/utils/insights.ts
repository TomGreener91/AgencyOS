import { CONFIG_LISTS } from '@/config/configLists';
import { LEVEL_VALUES } from '@/config/defaults';
import type {
  ActionItem,
  ConfigItem,
  CrmSettings,
  CustomFieldDefinition,
  CustomFieldValues,
  OrganisationRelationship,
  Stakeholder,
} from '@/types';
import { isInactive, recencyRatio } from '@/utils/cadence';
import { readAttr } from '@/utils/configItems';
import {
  breakdownByField,
  NO_VALUE,
  resolveFieldValues,
  serializeFieldFilters,
} from '@/utils/customFields';
import { diffCalendarDays, formatDateKey, parseLocalDate } from '@/utils/date';
import type { InsightsActivity, InsightsActivityInput } from '@/utils/insightsActivity';
import { computeOrgRollup, type RollupData } from '@/utils/orgRollups';
import { ancestorsOf, descendantIdsOf } from '@/utils/orgTree';
import { isSingleThreaded, projectOutcome } from '@/utils/pipeline';
import { filterStakeholders } from '@/utils/stakeholderFilters';

export type InsightsData = RollupData & {
  touchpointTypes: Map<string, ConfigItem>;
  settings: CrmSettings;
};

export type InsightsScope = {
  scope?: string;
  subUnits: boolean;
  relationship?: OrganisationRelationship;
  ownerIds?: string[];
  sectorIds?: string[];
  fields?: CustomFieldValues;
};

type Range = { start: Date; end: Date };

const inRange = (date: string | undefined, range: Range): boolean => {
  if (!date) return false;
  const d = parseLocalDate(date);
  return !Number.isNaN(d.getTime()) && d >= range.start && d <= range.end;
};

const typeFlag = (data: InsightsData, typeId: string | undefined, key: string): boolean => {
  const type = typeId ? data.touchpointTypes.get(typeId) : undefined;
  return Boolean(type && readAttr<boolean>(type, CONFIG_LISTS.touchpointTypes, key));
};

/** What an Insights scope keeps: the matching people and, when a unit is chosen, its units. */
export type InsightsScopeMatch = {
  people: Stakeholder[];
  personIds: Set<string>;
  units: Set<string> | null;
  /** Whether a record sits in the scoped units or involves a kept person. */
  involves: (clientId: string | undefined, stakeholderIds: string[] | undefined) => boolean;
};

/**
 * Works out what a scope keeps from the reference data; null when nothing is filtered.
 */
export const insightsScopeMatch = (
  data: InsightsData,
  s: InsightsScope,
): InsightsScopeMatch | null => {
  const peopleFiltered = Boolean(
    s.scope ||
    s.relationship ||
    s.ownerIds?.length ||
    s.sectorIds?.length ||
    Object.values(s.fields ?? {}).some((v) => v.length),
  );
  if (!peopleFiltered) return null;
  const people = filterStakeholders(
    data.stakeholders,
    {
      scope: s.scope,
      subUnits: s.subUnits,
      relationship: s.relationship,
      ownerIds: s.ownerIds,
      sectorIds: s.sectorIds,
      fields: s.fields ? serializeFieldFilters(s.fields) : undefined,
      archived: true,
    },
    { index: data.index, settings: data.settings, now: new Date() },
  );
  const personIds = new Set(people.map((p) => p.id));
  const units = s.scope
    ? s.subUnits === false
      ? new Set([s.scope])
      : descendantIdsOf(s.scope, data.index, { includeArchived: true })
    : null;
  return {
    people,
    personIds,
    units,
    involves: (clientId, stakeholderIds) =>
      (units && clientId ? units.has(clientId) : false) ||
      (stakeholderIds ?? []).some((id) => personIds.has(id)),
  };
};

/**
 * Narrows insights data to an organisation subtree and/or people filters; projects are kept
 * when they sit in scope or involve a kept person.
 */
export const scopeInsightsData = (data: InsightsData, s: InsightsScope): InsightsData => {
  const match = insightsScopeMatch(data, s);
  if (!match) return data;
  return {
    ...data,
    stakeholders: match.people,
    projects: data.projects.filter((p) => match.involves(p.clientId, p.stakeholderIds)),
  };
};

/**
 * Narrows actions read from the server to a scope, keeping those in its units or involving a kept person.
 */
export const scopeActions = (
  data: InsightsData,
  s: InsightsScope,
  actions: ActionItem[],
): ActionItem[] => {
  const match = insightsScopeMatch(data, s);
  return match ? actions.filter((a) => match.involves(a.clientId, a.stakeholderIds)) : actions;
};

/**
 * Headline relationship KPIs for a period from the reference data; activity figures come from crmInsights.
 */
export const computeKpis = (data: InsightsData, range: Range, now: Date) => {
  const people = data.stakeholders.filter((s) => !s.archived);
  const projects = data.projects;
  const influenced = projects.filter((p) => inRange(p.involvedAt, range) && p.influenced);
  return {
    activeStakeholders: people.length,
    activeRelationships: people.filter((s) => !isInactive(s, data.settings, now)).length,
    projectsIdentified: projects.filter((p) => inRange(p.createdAt ?? p.startDate, range)).length,
    projectsInfluenced: influenced.length,
    valueInfluenced: influenced.reduce((sum, p) => sum + (p.estimatedBudgetValue ?? 0), 0),
  };
};

/**
 * How many active people sit at each relationship level (index = level), and how many aren't rated yet.
 */
export const relationshipSpread = (data: InsightsData): { levels: number[]; unset: number } => {
  const levels = LEVEL_VALUES.map(() => 0);
  let unset = 0;
  for (const person of data.stakeholders) {
    if (person.archived) continue;
    const level = person.relationshipLevel;
    if (level === undefined || levels[level] === undefined) unset += 1;
    else levels[level] += 1;
  }
  return { levels, unset };
};

/**
 * Median days between a person's first touchpoint and their first meeting; null without data.
 */
export const medianDaysToFirstMeeting = (data: InsightsData): number | null => {
  const days: number[] = [];
  for (const person of data.stakeholders) {
    if (!person.firstTouchpointAt || !person.firstMeetingAt) continue;
    days.push(
      diffCalendarDays(
        parseLocalDate(person.firstTouchpointAt),
        parseLocalDate(person.firstMeetingAt),
      ),
    );
  }
  if (days.length === 0) return null;
  days.sort((a, b) => a - b);
  const mid = Math.floor(days.length / 2);
  return days.length % 2 ? days[mid] : (days[mid - 1] + days[mid]) / 2;
};

const valuesFor = (
  own: string[] | undefined,
  unitId: string,
  field: CustomFieldDefinition,
  data: InsightsData,
): string[] =>
  own?.length
    ? own
    : field.appliesTo.includes('organisation')
      ? resolveFieldValues(unitId, field, data.index).values
      : [];

/**
 * Active people per value of a custom field, using their unit's answer when they have none.
 */
export const peopleByField = (data: InsightsData, field: CustomFieldDefinition) =>
  breakdownByField(
    data.stakeholders
      .filter((s) => !s.archived)
      .map((s) => ({
        values: valuesFor(s.fields?.[field.id], s.clientId, field, data),
        weight: 1,
      })),
  );

/**
 * Estimated value of projects still being pursued, per value of a custom field.
 */
export const pipelineByField = (data: InsightsData, field: CustomFieldDefinition) =>
  breakdownByField(
    data.projects
      .filter((p) => projectOutcome(p) === 'open')
      .map((p) => ({
        values: valuesFor(p.fields?.[field.id], p.clientId, field, data),
        weight: p.estimatedBudgetValue ?? 0,
      })),
  );

/**
 * Headline pipeline figures: projects being pursued, their value and single-threaded ones.
 */
export const pipelineSummary = (data: InsightsData) => {
  const open = data.projects.filter((p) => projectOutcome(p) === 'open');
  const people = new Map(data.stakeholders.map((s) => [s.id, s]));
  return {
    openCount: open.length,
    openValue: open.reduce((sum, p) => sum + (p.estimatedBudgetValue ?? 0), 0),
    singleThreaded: open.filter((p) => isSingleThreaded(p, people)).length,
  };
};

/**
 * Ranks organisation units at a given depth by revenue, pipeline, people or account importance.
 */
export const topOrganisations = (
  data: InsightsData,
  opts: {
    depth: number;
    metric: 'revenue' | 'pipeline' | 'people' | 'importance';
    limit: number;
    now: Date;
  },
) => {
  const units = [...data.index.byId.values()].filter(
    (u) => !u.archived && ancestorsOf(u.id, data.index).length === opts.depth,
  );
  return units
    .map((u) => {
      if (opts.metric === 'importance') return { clientId: u.id, value: u.importanceLevel };
      const rollup = computeOrgRollup(u.id, data, { includeDescendants: true });
      const value =
        opts.metric === 'revenue'
          ? rollup.revenue
          : opts.metric === 'pipeline'
            ? rollup.pipelineValue
            : rollup.peopleCount;
      return { clientId: u.id, value };
    })
    .filter(
      (entry): entry is { clientId: string; value: number } =>
        typeof entry.value === 'number' && entry.value > 0,
    )
    .sort((a, b) => b.value - a.value || a.clientId.localeCompare(b.clientId))
    .slice(0, opts.limit);
};

const hasPeopleFilter = (s: InsightsScope): boolean =>
  Boolean(
    s.relationship ||
    s.ownerIds?.length ||
    s.sectorIds?.length ||
    Object.values(s.fields ?? {}).some((v) => v.length),
  );

/**
 * Builds the crmInsights request for the filters: the people matching any people filter, or the
 * scope's people for its level history, worked out from the reference data the browser holds.
 */
export const insightsActivityInput = (
  data: InsightsData,
  s: InsightsScope,
  range: Range,
  ctx: { today: string; staffIds: string[]; fields: InsightsActivityInput['fields'] },
): InsightsActivityInput => {
  const kept = s.scope || hasPeopleFilter(s) ? scopeInsightsData(data, s).stakeholders : [];
  const keptIds = kept.map((p) => p.id).sort();
  const types = [...data.touchpointTypes.values()];
  return {
    range: { from: formatDateKey(range.start), to: formatDateKey(range.end) },
    today: ctx.today,
    ...(s.scope ? { scope: { unitId: s.scope, includeSubUnits: s.subUnits !== false } } : {}),
    ...(hasPeopleFilter(s) ? { personIds: keptIds } : {}),
    ...(s.scope && !hasPeopleFilter(s) ? { scopePersonIds: keptIds } : {}),
    typeIds: types.map((t) => t.id),
    introductionTypeIds: types
      .filter((t) => typeFlag(data, t.id, 'countsAsIntroduction'))
      .map((t) => t.id),
    staffIds: ctx.staffIds,
    fields: ctx.fields,
  };
};

/** Touchpoints and introductions per staff member from the callable's figures, busiest first. */
export const staffActivityFrom = (activity: InsightsActivity) =>
  Object.entries(activity.byStaff)
    .map(([staffId, counts]) => ({ staffId, ...counts }))
    .sort((a, b) => b.touchpoints - a.touchpoints || a.staffId.localeCompare(b.staffId));

const asBreakdown = (counts: Record<string, number>) =>
  Object.entries(counts)
    .filter(([, total]) => total > 0)
    .map(([valueId, total]) => ({ valueId, total }))
    .sort((a, b) => b.total - a.total || a.valueId.localeCompare(b.valueId));

/** Touchpoints per type from the callable's figures, with untyped ones under "none", busiest first. */
export const typeActivityFrom = (activity: InsightsActivity) =>
  asBreakdown({ ...activity.byType, [NO_VALUE]: activity.untyped });

/** Touchpoints per value of a custom field from the callable's figures, largest first. */
export const fieldActivityFrom = (activity: InsightsActivity, fieldId: string) =>
  asBreakdown(activity.byField[fieldId] ?? {});

/** The share of next steps due in the period that were done on time; null when none were due. */
export const stepCompletionFrom = (activity: InsightsActivity): number | null =>
  activity.steps.due ? activity.steps.onTime / activity.steps.due : null;

/**
 * Plots rated people with importance across and relationship up (0–1 axes); dot opacity follows contact recency.
 */
export const mapPoints = (data: InsightsData, now: Date) =>
  data.stakeholders
    .filter((s) => !s.archived)
    .flatMap((s) => {
      if (s.importanceLevel === undefined || s.relationshipLevel === undefined) return [];
      return [
        {
          stakeholderId: s.id,
          x: s.importanceLevel / 5,
          y: s.relationshipLevel / 5,
          opacity: Math.max(0.15, recencyRatio(s, data.settings, now)),
        },
      ];
    });
