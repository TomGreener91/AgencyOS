// The browser's Insights activity figures from before the crmInsights callable, computed over whole
// in-memory arrays. The app no longer holds those arrays; the parity tests keep these as the oracle
// the callable's counts are compared with.
import { CONFIG_LISTS } from '@/config/configLists';
import type { ActionItem, CustomFieldDefinition, Engagement, LevelHistoryEntry } from '@/types';
import { readAttr } from '@/utils/configItems';
import { breakdownByField, resolveFieldValues } from '@/utils/customFields';
import { parseLocalDate } from '@/utils/date';
import {
  insightsScopeMatch,
  scopeInsightsData,
  type InsightsData,
  type InsightsScope,
} from '@/utils/insights';

/** Insights reference data plus the whole activity arrays the browser used to hold. */
export type InsightsRecords = InsightsData & {
  engagements: Engagement[];
  actions: ActionItem[];
  levelHistory: LevelHistoryEntry[];
};

type Range = { start: Date; end: Date };

const inRange = (date: string | undefined, range: Range): boolean => {
  if (!date) return false;
  const d = parseLocalDate(date);
  return !Number.isNaN(d.getTime()) && d >= range.start && d <= range.end;
};

const isIntroduction = (data: InsightsRecords, typeId: string | undefined): boolean => {
  const type = typeId ? data.touchpointTypes.get(typeId) : undefined;
  return Boolean(
    type && readAttr<boolean>(type, CONFIG_LISTS.touchpointTypes, 'countsAsIntroduction'),
  );
};

/** Narrows the records to a scope: touchpoints and actions in its units or involving a kept person. */
export const scopeInsightsRecords = (data: InsightsRecords, s: InsightsScope): InsightsRecords => {
  const match = insightsScopeMatch(data, s);
  if (!match) return data;
  return {
    ...data,
    ...scopeInsightsData(data, s),
    engagements: data.engagements.filter((e) => match.involves(e.clientId, e.stakeholderIds)),
    actions: data.actions.filter((a) => match.involves(a.clientId, a.stakeholderIds)),
    levelHistory: data.levelHistory.filter((h) =>
      h.subjectType === 'stakeholder'
        ? match.personIds.has(h.subjectId)
        : !match.units || match.units.has(h.subjectId),
    ),
  };
};

/** Introductions in the period and the share of next steps due in it that were done on time. */
export const activityKpis = (data: InsightsRecords, range: Range) => {
  const steps = data.actions.filter((a) => inRange(a.dueDate, range));
  const completedOnTime = steps.filter(
    (a) => a.completedAt && a.completedAt.slice(0, 10) <= a.dueDate,
  ).length;
  return {
    introductions: data.engagements.filter(
      (e) => inRange(e.date, range) && isIntroduction(data, e.typeId),
    ).length,
    nextStepCompletion: steps.length ? completedOnTime / steps.length : null,
  };
};

/** Counts people whose relationship level went up or down within the period (first ratings don't count). */
export const levelMovement = (
  data: InsightsRecords,
  range: Range,
): { up: number; down: number } => {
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

/** Touchpoints and introductions per staff member in the period, busiest first. */
export const activityByStaff = (data: InsightsRecords, range: Range) => {
  const counts = new Map<string, { staffId: string; touchpoints: number; introductions: number }>();
  for (const e of data.engagements) {
    if (!inRange(e.date, range)) continue;
    const intro = isIntroduction(data, e.typeId);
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

/** Touchpoints per value of a custom field in the period: the people's answers, else the unit's, else none. */
export const activityByField = (
  data: InsightsRecords,
  range: Range,
  field: CustomFieldDefinition,
) =>
  breakdownByField(
    data.engagements
      .filter((e) => inRange(e.date, range))
      .map((e) => {
        const fromPeople = [
          ...new Set(
            data.stakeholders
              .filter((s) => e.stakeholderIds?.includes(s.id))
              .flatMap((s) => s.fields?.[field.id] ?? []),
          ),
        ];
        const values = fromPeople.length
          ? fromPeople
          : resolveFieldValues(e.clientId, field, data.index).values;
        return { values, weight: 1 };
      }),
  );

/** Touchpoints per touchpoint type in the period, busiest first. */
export const activityByType = (data: InsightsRecords, range: Range) =>
  breakdownByField(
    data.engagements
      .filter((e) => inRange(e.date, range))
      .map((e) => ({ values: e.typeId ? [e.typeId] : [], weight: 1 })),
  );
