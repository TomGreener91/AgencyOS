import type { ActionItem, Engagement, LevelHistoryEntry, Stakeholder } from '@/types';
import { derivePersonActivity, fieldAnswerIds } from '@/utils/crmDerived';

export type CrmWriteSet = {
  engagements: Engagement[];
  deleteEngagementIds: string[];
  actions: ActionItem[];
  deleteActionIds: string[];
  /** Recomputed people, applied in memory for instant display only; triggers own the stored values, so these are not persisted. */
  stakeholders: Stakeholder[];
  levelHistory: LevelHistoryEntry[];
};

/** An action as edited in a form; an id means it already exists. */
export type ActionDraft = {
  id?: string;
  text: string;
  dueDate: string;
  ownerId: string;
  completedAt?: string;
};

const EMPTY: CrmWriteSet = {
  engagements: [],
  deleteEngagementIds: [],
  actions: [],
  deleteActionIds: [],
  stakeholders: [],
  levelHistory: [],
};

/**
 * Derives a person's last-touched date (from touchpoints) and earliest open action due date (from actions).
 */
export const deriveStakeholderActivity = (
  stakeholderId: string,
  engagements: Engagement[],
  actions: ActionItem[],
): { lastTouchpointAt?: string; nextStepDueAt?: string } => {
  const { lastTouchpointAt, nextStepDueAt } = derivePersonActivity(
    stakeholderId,
    engagements,
    actions,
    () => false,
  );
  return {
    ...(lastTouchpointAt ? { lastTouchpointAt } : {}),
    ...(nextStepDueAt ? { nextStepDueAt } : {}),
  };
};

const refreshActivity = (
  ids: Iterable<string>,
  engagements: Engagement[],
  actions: ActionItem[],
  original: Map<string, Stakeholder>,
): Stakeholder[] => {
  const result: Stakeholder[] = [];
  for (const id of new Set(ids)) {
    const before = original.get(id);
    if (!before) continue;
    const activity = deriveStakeholderActivity(id, engagements, actions);
    if (
      activity.lastTouchpointAt === before.lastTouchpointAt &&
      activity.nextStepDueAt === before.nextStepDueAt
    ) {
      continue;
    }
    const { lastTouchpointAt: _last, nextStepDueAt: _next, ...rest } = before;
    result.push({ ...rest, ...activity });
  }
  return result;
};

/** Stamps the open flag the server filters on, derived from completion. */
const withOpenFlag = (action: ActionItem): ActionItem => ({ ...action, open: !action.completedAt });

/** Replaces some actions in a list and removes others, returning the list as it will be saved. */
const applyActions = (all: ActionItem[], upserts: ActionItem[], deleteIds: string[]) => {
  const gone = new Set([...deleteIds, ...upserts.map((a) => a.id)]);
  return [...all.filter((a) => !gone.has(a.id)), ...upserts];
};

/**
 * Plans every write for creating or editing a touchpoint: the touchpoint, its actions, and affected people.
 */
export const planTouchpointSave = (input: {
  prev?: Engagement;
  next: Engagement;
  engagements: Engagement[];
  actions: ActionItem[];
  /** The touchpoint's actions as edited; omit to keep its existing actions as they are. */
  actionDrafts?: ActionDraft[];
  stakeholders: Map<string, Stakeholder>;
  changedBy: string;
  now: string;
  newId: () => string;
}): CrmWriteSet => {
  const { prev, next, changedBy, now, newId } = input;
  const stamped: Engagement = prev
    ? { ...next, updatedAt: now }
    : { ...next, createdAt: next.createdAt ?? now, createdBy: next.createdBy ?? changedBy };
  const saved: Engagement = { ...stamped, ...fieldAnswerIds(stamped.fields) };
  const postEngagements = [...input.engagements.filter((e) => e.id !== next.id), saved];

  const existing = input.actions.filter((a) => a.touchpointId === next.id);
  const byId = new Map(existing.map((a) => [a.id, a]));
  const people = next.stakeholderIds ?? [];
  const link = { touchpointId: next.id, clientId: next.clientId, stakeholderIds: [...people] };
  const rawUpserts = input.actionDrafts
    ? input.actionDrafts
        .filter((d) => d.text.trim())
        .map<ActionItem>((d) => {
          const before = d.id ? byId.get(d.id) : undefined;
          return {
            id: before?.id ?? newId(),
            text: d.text.trim(),
            dueDate: d.dueDate,
            ownerId: d.ownerId,
            ...(d.completedAt ? { completedAt: d.completedAt } : {}),
            ...link,
            createdAt: before?.createdAt ?? now,
            createdBy: before?.createdBy ?? changedBy,
            ...(before ? { updatedAt: now } : {}),
          };
        })
    : existing
        .filter(
          (a) =>
            a.clientId !== next.clientId ||
            a.stakeholderIds.length !== people.length ||
            a.stakeholderIds.some((id) => !people.includes(id)),
        )
        .map<ActionItem>((a) => ({ ...a, ...link, updatedAt: now }));
  const upserts = rawUpserts.map(withOpenFlag);
  const kept = new Set(upserts.map((a) => a.id));
  const deleteActionIds = input.actionDrafts
    ? existing.filter((a) => !kept.has(a.id)).map((a) => a.id)
    : [];
  const postActions = applyActions(input.actions, upserts, deleteActionIds);

  const affected = [
    ...(prev?.stakeholderIds ?? []),
    ...people,
    ...existing.flatMap((a) => a.stakeholderIds),
  ];
  return {
    ...EMPTY,
    engagements: [saved],
    actions: upserts,
    deleteActionIds,
    stakeholders: refreshActivity(affected, postEngagements, postActions, input.stakeholders),
  };
};

/**
 * Plans the writes for deleting a touchpoint and its actions, recomputing the people involved.
 */
export const planTouchpointDelete = (input: {
  prev: Engagement;
  engagements: Engagement[];
  actions: ActionItem[];
  stakeholders: Map<string, Stakeholder>;
}): CrmWriteSet => {
  const own = input.actions.filter((a) => a.touchpointId === input.prev.id);
  const deleteActionIds = own.map((a) => a.id);
  const postEngagements = input.engagements.filter((e) => e.id !== input.prev.id);
  const postActions = applyActions(input.actions, [], deleteActionIds);
  return {
    ...EMPTY,
    deleteEngagementIds: [input.prev.id],
    deleteActionIds,
    stakeholders: refreshActivity(
      [...(input.prev.stakeholderIds ?? []), ...own.flatMap((a) => a.stakeholderIds)],
      postEngagements,
      postActions,
      input.stakeholders,
    ),
  };
};

/**
 * Plans saving one action on its own (new, edited or completed), refreshing the people it involves.
 */
export const planActionSave = (input: {
  prev?: ActionItem;
  next: ActionItem;
  actions: ActionItem[];
  engagements: Engagement[];
  stakeholders: Map<string, Stakeholder>;
  now: string;
}): CrmWriteSet => {
  const saved: ActionItem = withOpenFlag(
    input.prev ? { ...input.next, updatedAt: input.now } : input.next,
  );
  const postActions = applyActions(input.actions, [saved], []);
  return {
    ...EMPTY,
    actions: [saved],
    stakeholders: refreshActivity(
      [...(input.prev?.stakeholderIds ?? []), ...saved.stakeholderIds],
      input.engagements,
      postActions,
      input.stakeholders,
    ),
  };
};

/**
 * Plans deleting one action, refreshing the people it involved.
 */
export const planActionDelete = (input: {
  prev: ActionItem;
  actions: ActionItem[];
  engagements: Engagement[];
  stakeholders: Map<string, Stakeholder>;
}): CrmWriteSet => ({
  ...EMPTY,
  deleteActionIds: [input.prev.id],
  stakeholders: refreshActivity(
    input.prev.stakeholderIds,
    input.engagements,
    applyActions(input.actions, [], [input.prev.id]),
    input.stakeholders,
  ),
});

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
