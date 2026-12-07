import type { ActionItem, Touchpoint } from '@/types';
import { derivePersonActivity } from '@/utils/crmDerived';

export type CrmWriteSet = {
  touchpoints: Touchpoint[];
  deleteTouchpointIds: string[];
  actions: ActionItem[];
  deleteActionIds: string[];
};

/** An action as edited in a form; an id means it already exists. */
export type ActionDraft = {
  id?: string;
  text: string;
  /** Kept as it was; the action form edits it. */
  description?: string;
  dueDate: string;
  ownerId: string;
  completedAt?: string;
};

const EMPTY: CrmWriteSet = {
  touchpoints: [],
  deleteTouchpointIds: [],
  actions: [],
  deleteActionIds: [],
};

/**
 * Derives a person's last-touched date (from touchpoints) and earliest open action due date (from actions).
 */
export const derivePersonDates = (
  personId: string,
  touchpoints: Touchpoint[],
  actions: ActionItem[],
): { lastTouchpointAt?: string; nextStepDueAt?: string } => {
  const { lastTouchpointAt, nextStepDueAt } = derivePersonActivity(
    personId,
    touchpoints,
    actions,
    () => false,
  );
  return {
    ...(lastTouchpointAt ? { lastTouchpointAt } : {}),
    ...(nextStepDueAt ? { nextStepDueAt } : {}),
  };
};

const samePeople = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id) => b.includes(id));

/**
 * Plans every write for creating or editing a touchpoint: the touchpoint and its actions.
 */
export const planTouchpointSave = (input: {
  prev?: Touchpoint;
  next: Touchpoint;
  /** The touchpoint's actions as stored, read by query. */
  existingActions: ActionItem[];
  /** The touchpoint's actions as edited; omit to keep its existing actions as they are. */
  actionDrafts?: ActionDraft[];
  changedBy: string;
  now: string;
  newId: () => string;
}): CrmWriteSet => {
  const { prev, next, changedBy, now, newId } = input;
  const stamped: Touchpoint = prev
    ? { ...next, updatedAt: now }
    : { ...next, createdAt: next.createdAt ?? now, createdBy: next.createdBy ?? changedBy };

  const existing = input.existingActions.filter((a) => a.touchpointId === next.id);
  const byId = new Map(existing.map((a) => [a.id, a]));
  const people = next.personIds ?? [];
  const link = {
    touchpointId: next.id,
    organisationId: next.organisationId,
    personIds: [...people],
  };
  const upserts = input.actionDrafts
    ? input.actionDrafts
        .filter((d) => d.text.trim())
        .map<ActionItem>((d) => {
          const before = d.id ? byId.get(d.id) : undefined;
          return {
            id: before?.id ?? newId(),
            text: d.text.trim(),
            ...(d.description ? { description: d.description } : {}),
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
        .filter((a) => a.organisationId !== next.organisationId || !samePeople(a.personIds, people))
        .map<ActionItem>((a) => ({ ...a, ...link, updatedAt: now }));
  const kept = new Set(upserts.map((a) => a.id));
  const deleteActionIds = input.actionDrafts
    ? existing.filter((a) => !kept.has(a.id)).map((a) => a.id)
    : [];
  return { ...EMPTY, touchpoints: [stamped], actions: upserts, deleteActionIds };
};

/**
 * Plans the writes for deleting a touchpoint and its stored actions.
 */
export const planTouchpointDelete = (input: {
  prev: Touchpoint;
  existingActions: ActionItem[];
}): CrmWriteSet => ({
  ...EMPTY,
  deleteTouchpointIds: [input.prev.id],
  deleteActionIds: input.existingActions
    .filter((a) => a.touchpointId === input.prev.id)
    .map((a) => a.id),
});

/**
 * Plans saving one action on its own (new, edited or completed); the server derives open and on-time on read.
 */
export const planActionSave = (input: {
  prev?: ActionItem;
  next: ActionItem;
  now: string;
}): CrmWriteSet => ({
  ...EMPTY,
  actions: [input.prev ? { ...input.next, updatedAt: input.now } : input.next],
});

/**
 * Plans deleting one action.
 */
export const planActionDelete = (input: { prev: ActionItem }): CrmWriteSet => ({
  ...EMPTY,
  deleteActionIds: [input.prev.id],
});
