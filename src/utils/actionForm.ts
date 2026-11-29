import type { ActionItem } from '@/types';

/** An action as edited in the stand-alone action form. */
export type ActionFormDraft = {
  text: string;
  dueDate: string;
  ownerId: string;
  clientId?: string;
  stakeholderIds: string[];
  done: boolean;
};

/**
 * Loads an existing action into the form.
 */
export const draftFromAction = (a: ActionItem): ActionFormDraft => ({
  text: a.text,
  dueDate: a.dueDate,
  ownerId: a.ownerId,
  ...(a.clientId ? { clientId: a.clientId } : {}),
  stakeholderIds: [...a.stakeholderIds],
  done: Boolean(a.completedAt),
});

/**
 * Lists what stops an action from being saved, in form order.
 */
export const validateActionDraft = (d: ActionFormDraft): string[] => [
  ...(d.text.trim() ? [] : ['Describe the action.']),
  ...(d.dueDate ? [] : ['Choose a due date.']),
  ...(d.ownerId ? [] : ['Choose an owner.']),
];

/**
 * Builds the action to save; a touchpoint's action keeps the touchpoint's unit and people, which follow the touchpoint.
 */
export const actionFromDraft = (
  d: ActionFormDraft,
  meta: { prev?: ActionItem; id: string; now: string },
): ActionItem => {
  const { prev } = meta;
  const links = prev?.touchpointId
    ? {
        touchpointId: prev.touchpointId,
        ...(prev.clientId ? { clientId: prev.clientId } : {}),
        stakeholderIds: prev.stakeholderIds,
      }
    : { ...(d.clientId ? { clientId: d.clientId } : {}), stakeholderIds: d.stakeholderIds };
  const completedAt = d.done ? (prev?.completedAt ?? meta.now) : undefined;
  return {
    id: prev?.id ?? meta.id,
    text: d.text.trim(),
    dueDate: d.dueDate,
    ownerId: d.ownerId,
    ...(completedAt ? { completedAt } : {}),
    ...links,
    createdAt: prev?.createdAt ?? meta.now,
    createdBy: prev?.createdBy ?? '',
    ...(prev?.updatedAt ? { updatedAt: prev.updatedAt } : {}),
  };
};
