import type { Engagement, StageHistoryEntry, Stakeholder } from '@/types';

export type CrmWriteSet = {
  engagements: Engagement[];
  deleteEngagementIds: string[];
  stakeholders: Stakeholder[];
  stageHistory: StageHistoryEntry[];
};

type StageMeta = { changedBy: string; now: string; newId: () => string; touchpointId?: string };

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

/**
 * Moves a person to a new journey stage and produces the history entry; null when the stage is unchanged.
 */
export const planStageChange = (
  stakeholder: Stakeholder,
  toStageId: string,
  meta: StageMeta,
): { stakeholder: Stakeholder; entry: StageHistoryEntry } | null => {
  if (stakeholder.journeyStageId === toStageId) return null;
  const entry: StageHistoryEntry = {
    id: meta.newId(),
    stakeholderId: stakeholder.id,
    ...(stakeholder.journeyStageId ? { fromStageId: stakeholder.journeyStageId } : {}),
    toStageId,
    changedAt: meta.now,
    changedBy: meta.changedBy,
    ...(meta.touchpointId ? { touchpointId: meta.touchpointId } : {}),
  };
  return { stakeholder: { ...stakeholder, journeyStageId: toStageId }, entry };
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
 * Plans every write for creating or editing a touchpoint: the touchpoint, new stage changes, and affected people.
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
  const next: Engagement = input.next.stageChanges
    ? {
        ...input.next,
        stageChanges: input.next.stageChanges.filter((c) => attendees.has(c.stakeholderId)),
      }
    : input.next;
  const saved: Engagement = prev
    ? { ...next, updatedAt: now }
    : { ...next, createdAt: next.createdAt ?? now, createdBy: next.createdBy ?? changedBy };
  const postList = [...input.engagements.filter((e) => e.id !== next.id), saved];

  const working = new Map<string, Stakeholder>();
  const stageHistory: StageHistoryEntry[] = [];
  const stageChanged = new Set<string>();
  const appliedBefore = new Set(
    (prev?.stageChanges ?? []).map((c) => `${c.stakeholderId}:${c.toStageId}`),
  );
  for (const change of next.stageChanges ?? []) {
    if (appliedBefore.has(`${change.stakeholderId}:${change.toStageId}`)) continue;
    const current = working.get(change.stakeholderId) ?? stakeholders.get(change.stakeholderId);
    if (!current) continue;
    const planned = planStageChange(current, change.toStageId, {
      changedBy,
      now,
      newId,
      touchpointId: next.id,
    });
    if (!planned) continue;
    working.set(current.id, planned.stakeholder);
    stageHistory.push(planned.entry);
    stageChanged.add(current.id);
  }

  const affected = new Set([
    ...(prev?.stakeholderIds ?? []),
    ...(next.stakeholderIds ?? []),
    ...stageChanged,
  ]);
  return {
    engagements: [saved],
    deleteEngagementIds: [],
    stakeholders: refreshActivity(affected, postList, working, stakeholders, stageChanged),
    stageHistory,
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
    stageHistory: [],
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
