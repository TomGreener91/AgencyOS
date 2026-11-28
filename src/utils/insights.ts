import { CONFIG_LISTS } from '@/config/configLists';
import { LEVEL_VALUES } from '@/config/defaults';
import type {
  ConfigItem,
  CrmSettings,
  Engagement,
  LevelHistoryEntry,
  OrganisationRelationship,
} from '@/types';
import { isInactive, recencyRatio } from '@/utils/cadence';
import { readAttr } from '@/utils/configItems';
import { diffCalendarDays, parseLocalDate } from '@/utils/date';
import { computeOrgRollup, type RollupData } from '@/utils/orgRollups';
import { ancestorsOf, descendantIdsOf, resolveInherited } from '@/utils/orgTree';
import { isInfluenced } from '@/utils/pipeline';
import { filterStakeholders } from '@/utils/stakeholderFilters';

export type InsightsData = RollupData & {
  levelHistory: LevelHistoryEntry[];
  touchpointTypes: Map<string, ConfigItem>;
  settings: CrmSettings;
};

export type InsightsScope = {
  scope?: string;
  subUnits: boolean;
  relationship?: OrganisationRelationship;
  ownerIds?: string[];
  marketIds?: string[];
  sectorIds?: string[];
  archetypeIds?: string[];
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

/**
 * Narrows insights data to an organisation subtree and/or people filters; touchpoints and
 * projects are kept when they sit in scope or involve a kept person.
 */
export const scopeInsightsData = (data: InsightsData, s: InsightsScope): InsightsData => {
  const peopleFiltered = Boolean(
    s.scope ||
    s.relationship ||
    s.ownerIds?.length ||
    s.marketIds?.length ||
    s.sectorIds?.length ||
    s.archetypeIds?.length,
  );
  if (!peopleFiltered) return data;
  const people = filterStakeholders(
    data.stakeholders,
    {
      scope: s.scope,
      subUnits: s.subUnits,
      relationship: s.relationship,
      ownerIds: s.ownerIds,
      marketIds: s.marketIds,
      sectorIds: s.sectorIds,
      archetypeIds: s.archetypeIds,
      archived: true,
    },
    { index: data.index, settings: data.settings, now: new Date() },
  );
  const kept = new Set(people.map((p) => p.id));
  const units = s.scope
    ? s.subUnits === false
      ? new Set([s.scope])
      : descendantIdsOf(s.scope, data.index, { includeArchived: true })
    : null;
  const involvesKept = (ids: string[] | undefined): boolean =>
    (ids ?? []).some((id) => kept.has(id));
  return {
    ...data,
    stakeholders: people,
    engagements: data.engagements.filter(
      (e) => (units ? units.has(e.clientId) : false) || involvesKept(e.stakeholderIds),
    ),
    projects: data.projects.filter(
      (p) => (units ? units.has(p.clientId) : false) || involvesKept(p.stakeholderIds),
    ),
    levelHistory: data.levelHistory.filter((h) =>
      h.subjectType === 'stakeholder' ? kept.has(h.subjectId) : !units || units.has(h.subjectId),
    ),
  };
};

/**
 * Headline relationship KPIs for a period.
 */
export const computeKpis = (data: InsightsData, range: Range, now: Date) => {
  const people = data.stakeholders.filter((s) => !s.archived);
  const projects = data.projects;
  const influenced = projects.filter(
    (p) => inRange(p.involvedAt, range) && isInfluenced(p, data.engagements),
  );
  const steps = [
    ...data.engagements.map((e) => e.nextStep),
    ...projects.map((p) => p.nextStep),
  ].filter((step) => step && inRange(step.dueDate, range));
  const completedOnTime = steps.filter(
    (step) => step?.completedAt && step.completedAt.slice(0, 10) <= step.dueDate,
  ).length;
  return {
    activeStakeholders: people.length,
    activeRelationships: people.filter((s) => !isInactive(s, data.settings, now)).length,
    projectsIdentified: projects.filter((p) => inRange(p.createdAt ?? p.startDate, range)).length,
    projectsInfluenced: influenced.length,
    introductions: data.engagements.filter(
      (e) => inRange(e.date, range) && typeFlag(data, e.typeId, 'countsAsIntroduction'),
    ).length,
    nextStepCompletion: steps.length ? completedOnTime / steps.length : null,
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
 * Counts people whose relationship level went up or down within the period (first ratings don't count).
 */
export const levelMovement = (data: InsightsData, range: Range): { up: number; down: number } => {
  let up = 0;
  let down = 0;
  for (const h of data.levelHistory) {
    if (h.subjectType !== 'stakeholder' || h.level !== 'relationship') continue;
    if (h.from === undefined || !inRange(h.changedAt, range)) continue;
    if (h.to > h.from) up += 1;
    else if (h.to < h.from) down += 1;
  }
  return { up, down };
};

/**
 * Median days between a person's first touchpoint and their first meeting; null without data.
 */
export const medianDaysToFirstMeeting = (data: InsightsData): number | null => {
  const days: number[] = [];
  for (const person of data.stakeholders) {
    const mine = data.engagements
      .filter((e) => e.stakeholderIds?.includes(person.id))
      .sort((a, b) => a.date.localeCompare(b.date));
    const first = mine[0];
    const meeting = mine.find((e) => typeFlag(data, e.typeId, 'countsAsMeeting'));
    if (!first || !meeting) continue;
    days.push(diffCalendarDays(parseLocalDate(first.date), parseLocalDate(meeting.date)));
  }
  if (days.length === 0) return null;
  days.sort((a, b) => a - b);
  const mid = Math.floor(days.length / 2);
  return days.length % 2 ? days[mid] : (days[mid - 1] + days[mid]) / 2;
};

/**
 * Touchpoints and introductions per staff member in the period, busiest first.
 */
export const activityByStaff = (data: InsightsData, range: Range) => {
  const counts = new Map<string, { staffId: string; touchpoints: number; introductions: number }>();
  for (const e of data.engagements) {
    if (!inRange(e.date, range)) continue;
    const intro = typeFlag(data, e.typeId, 'countsAsIntroduction');
    for (const staffId of e.internalAttendeeIds) {
      const entry = counts.get(staffId) ?? { staffId, touchpoints: 0, introductions: 0 };
      entry.touchpoints += 1;
      if (intro) entry.introductions += 1;
      counts.set(staffId, entry);
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.touchpoints - a.touchpoints || a.staffId.localeCompare(b.staffId),
  );
};

const marketFor = (data: InsightsData, e: Engagement): string => {
  const person = data.stakeholders.find((s) => e.stakeholderIds?.includes(s.id) && s.marketId);
  if (person?.marketId) return person.marketId;
  return resolveInherited(e.clientId, 'marketId', data.index).value ?? 'none';
};

/**
 * Touchpoints per market in the period (person's market, else the unit's), busiest first.
 */
export const activityByMarket = (data: InsightsData, range: Range) => {
  const counts = new Map<string, number>();
  for (const e of data.engagements) {
    if (!inRange(e.date, range)) continue;
    const market = marketFor(data, e);
    counts.set(market, (counts.get(market) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([marketId, touchpoints]) => ({ marketId, touchpoints }))
    .sort((a, b) => b.touchpoints - a.touchpoints || a.marketId.localeCompare(b.marketId));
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
      const rollup = computeOrgRollup(u.id, data, { includeDescendants: true, now: opts.now });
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
