import type { Engagement, LevelHistoryEntry, Stakeholder } from '@/types';
import { planLevelHistory } from '@/utils/levels';

export type CrmWriteSet = {
  engagements: Engagement[];
  deleteEngagementIds: string[];
  stakeholders: Stakeholder[];
  levelHistory: LevelHistoryEntry[];
};

/**
 * Derives a person's last-touched date and earliest open next-step due date from their touchpoints.
 */
export const deriveStakeholderActivity = (
  stakeholderId: string,
  engagements: Engagement[],
): { lastTouchpointAt?: string; nextStepDueAt?: string } => {
  let lastTouchpointAt: string | undefined;
  let nextStepDueAt: string | undefined;
  for (const engagement of engagements) {
    if (!engagement.stakeholderIds?.includes(stakeholderId)) continue;
    if (!lastTouchpointAt || engagement.date > lastTouchpointAt) lastTouchpointAt = engagement.date;
    const step = engagement.nextStep;
    if (step && !step.completedAt && (!nextStepDueAt || step.dueDate < nextStepDueAt)) {
      nextStepDueAt = step.dueDate;
    }
  }
  return {
    ...(lastTouchpointAt ? { lastTouchpointAt } : {}),
    ...(nextStepDueAt ? { nextStepDueAt } : {}),
  };
};

const refreshActivity = (
  ids: Iterable<string>,
  engagements: Engagement[],
  working: Map<string, Stakeholder>,
  original: Map<string, Stakeholder>,
  forceIds: Set<string>,
): Stakeholder[] => {
  const result: Stakeholder[] = [];
  for (const id of ids) {
    const base = working.get(id) ?? original.get(id);
    if (!base) continue;
    const activity = deriveStakeholderActivity(id, engagements);
    const before = original.get(id);
    const changed =
      forceIds.has(id) ||
      activity.lastTouchpointAt !== before?.lastTouchpointAt ||
      activity.nextStepDueAt !== before?.nextStepDueAt;
    if (!changed) continue;
    const { lastTouchpointAt: _last, nextStepDueAt: _next, ...rest } = base;
    result.push({ ...rest, ...activity });
  }
  return result;
};

/**
 * Plans every write for creating or editing a touchpoint: the touchpoint, relationship level changes, and affected people.
 */
export const planTouchpointSave = (input: {
  prev?: Engagement;
  next: Engagement;
  engagements: Engagement[];
  stakeholders: Map<string, Stakeholder>;
  changedBy: string;
  now: string;
  newId: () => string;
}): CrmWriteSet => {
  const { prev, stakeholders, changedBy, now, newId } = input;
  const attendees = new Set(input.next.stakeholderIds ?? []);
  const next: Engagement = input.next.levelChanges
    ? {
        ...input.next,
        levelChanges: input.next.levelChanges.filter((c) => attendees.has(c.stakeholderId)),
      }
    : input.next;
  const saved: Engagement = prev
    ? { ...next, updatedAt: now }
    : { ...next, createdAt: next.createdAt ?? now, createdBy: next.createdBy ?? changedBy };
  const postList = [...input.engagements.filter((e) => e.id !== next.id), saved];

  const working = new Map<string, Stakeholder>();
  const levelHistory: LevelHistoryEntry[] = [];
  const levelChanged = new Set<string>();
  const appliedBefore = new Set(
    (prev?.levelChanges ?? []).map((c) => `${c.stakeholderId}:${c.to}`),
  );
  for (const change of next.levelChanges ?? []) {
    if (appliedBefore.has(`${change.stakeholderId}:${change.to}`)) continue;
    const current = working.get(change.stakeholderId) ?? stakeholders.get(change.stakeholderId);
    if (!current || current.relationshipLevel === change.to) continue;
    levelHistory.push(
      ...planLevelHistory(
        current,
        { relationshipLevel: change.to },
        {
          subjectType: 'stakeholder',
          subjectId: current.id,
          changedBy,
          now,
          newId,
          touchpointId: next.id,
        },
      ),
    );
    working.set(current.id, { ...current, relationshipLevel: change.to });
    levelChanged.add(current.id);
  }

  const affected = new Set([
    ...(prev?.stakeholderIds ?? []),
    ...(next.stakeholderIds ?? []),
    ...levelChanged,
  ]);
  return {
    engagements: [saved],
    deleteEngagementIds: [],
    stakeholders: refreshActivity(affected, postList, working, stakeholders, levelChanged),
    levelHistory,
  };
};

/**
 * Plans the writes for deleting a touchpoint, recomputing the people it involved.
 */
export const planTouchpointDelete = (input: {
  prev: Engagement;
  engagements: Engagement[];
  stakeholders: Map<string, Stakeholder>;
}): CrmWriteSet => {
  const postList = input.engagements.filter((e) => e.id !== input.prev.id);
  return {
    engagements: [],
    deleteEngagementIds: [input.prev.id],
    stakeholders: refreshActivity(
      input.prev.stakeholderIds ?? [],
      postList,
      new Map(),
      input.stakeholders,
      new Set(),
    ),
    levelHistory: [],
  };
};

/**
 * Stamps a person save, appending role history when their unit or job title changes.
 */
export const planStakeholderSave = (
  prev: Stakeholder | undefined,
  next: Stakeholder,
  now: string,
): Stakeholder => {
  if (!prev) return { ...next, updatedAt: now };
  const moved = prev.clientId !== next.clientId;
  const retitled = (prev.jobTitle ?? '') !== (next.jobTitle ?? '');
  if (!moved && !retitled) return { ...next, updatedAt: now };
  return {
    ...next,
    updatedAt: now,
    roleHistory: [
      ...next.roleHistory,
      {
        clientId: prev.clientId,
        ...(prev.jobTitle ? { jobTitle: prev.jobTitle } : {}),
        until: now,
      },
    ],
  };
};
