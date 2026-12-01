import type { ActionItem, Engagement, LevelHistoryEntry, Stakeholder } from '@/types';
import { derivePersonActivity, fieldAnswerIds, isCompletedOnTime } from '@/utils/crmDerived';

export type CrmWriteSet = {
  engagements: Engagement[];
  deleteEngagementIds: string[];
  actions: ActionItem[];
  deleteActionIds: string[];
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

/** Stamps the open and on-time flags the server filters and counts on, derived from completion. */
const withOpenFlag = (action: ActionItem): ActionItem => ({
  ...action,
  open: !action.completedAt,
  completedOnTime: isCompletedOnTime(action),
});

const samePeople = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id) => b.includes(id));

/**
 * Plans every write for creating or editing a touchpoint: the touchpoint and its actions.
 */
export const planTouchpointSave = (input: {
  prev?: Engagement;
  next: Engagement;
  /** The touchpoint's actions as stored, read by query. */
  existingActions: ActionItem[];
  /** The touchpoint's actions as edited; omit to keep its existing actions as they are. */
  actionDrafts?: ActionDraft[];
  changedBy: string;
  now: string;
  newId: () => string;
}): CrmWriteSet => {
  const { prev, next, changedBy, now, newId } = input;
  const stamped: Engagement = prev
    ? { ...next, updatedAt: now }
    : { ...next, createdAt: next.createdAt ?? now, createdBy: next.createdBy ?? changedBy };
  const saved: Engagement = { ...stamped, ...fieldAnswerIds(stamped.fields) };

  const existing = input.existingActions.filter((a) => a.touchpointId === next.id);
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
        .filter((a) => a.clientId !== next.clientId || !samePeople(a.stakeholderIds, people))
        .map<ActionItem>((a) => ({ ...a, ...link, updatedAt: now }));
  const upserts = rawUpserts.map(withOpenFlag);
  const kept = new Set(upserts.map((a) => a.id));
  const deleteActionIds = input.actionDrafts
    ? existing.filter((a) => !kept.has(a.id)).map((a) => a.id)
    : [];
  return { ...EMPTY, engagements: [saved], actions: upserts, deleteActionIds };
};

/**
 * Plans the writes for deleting a touchpoint and its stored actions.
 */
export const planTouchpointDelete = (input: {
  prev: Engagement;
  existingActions: ActionItem[];
}): CrmWriteSet => ({
  ...EMPTY,
  deleteEngagementIds: [input.prev.id],
  deleteActionIds: input.existingActions
    .filter((a) => a.touchpointId === input.prev.id)
    .map((a) => a.id),
});

/**
 * Plans saving one action on its own (new, edited or completed), keeping `open` in step with completion.
 */
export const planActionSave = (input: {
  prev?: ActionItem;
  next: ActionItem;
  now: string;
}): CrmWriteSet => ({
  ...EMPTY,
  actions: [withOpenFlag(input.prev ? { ...input.next, updatedAt: input.now } : input.next)],
});

/**
 * Plans deleting one action.
 */
export const planActionDelete = (input: { prev: ActionItem }): CrmWriteSet => ({
  ...EMPTY,
  deleteActionIds: [input.prev.id],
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
