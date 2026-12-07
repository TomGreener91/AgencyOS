import type { ActionItem, Touchpoint } from '@/types';

/** An action as edited in the stand-alone action form. */
export type ActionFormDraft = {
  text: string;
  description: string;
  dueDate: string;
  ownerId: string;
  organisationId?: string;
  personIds: string[];
  done: boolean;
  /** The touchpoint it follows up, if any; its organisation and people then follow the touchpoint. */
  touchpointId?: string;
};

/** What a new action starts with when added from a person or organisation page. */
export type ActionPrefill = { organisationId?: string; personIds?: string[] };

/**
 * Loads an existing action into the form.
 */
export const draftFromAction = (a: ActionItem): ActionFormDraft => ({
  text: a.text,
  description: a.description ?? '',
  dueDate: a.dueDate,
  ownerId: a.ownerId,
  ...(a.organisationId ? { organisationId: a.organisationId } : {}),
  personIds: [...a.personIds],
  done: Boolean(a.completedAt),
  ...(a.touchpointId ? { touchpointId: a.touchpointId } : {}),
});

/**
 * Lists what stops an action from being saved, in form order.
 */
export const validateActionDraft = (d: ActionFormDraft): string[] => [
  ...(d.text.trim() ? [] : ['Give the action a title.']),
  ...(d.dueDate ? [] : ['Choose a due date.']),
  ...(d.ownerId ? [] : ['Choose an owner.']),
];

/**
 * Builds the action to save; a touchpoint's action takes the touchpoint's unit and people, which follow the touchpoint.
 */
export const actionFromDraft = (
  d: ActionFormDraft,
  meta: { prev?: ActionItem; touchpoint?: Touchpoint; id: string; now: string },
): ActionItem => {
  const { prev, touchpoint } = meta;
  const fromTouchpoint =
    touchpoint?.id === d.touchpointId
      ? {
          organisationId: touchpoint?.organisationId,
          personIds: [...(touchpoint?.personIds ?? [])],
        }
      : { organisationId: prev?.organisationId, personIds: prev?.personIds ?? [] };
  const links = d.touchpointId
    ? {
        touchpointId: d.touchpointId,
        ...(fromTouchpoint.organisationId ? { organisationId: fromTouchpoint.organisationId } : {}),
        personIds: fromTouchpoint.personIds,
      }
    : { ...(d.organisationId ? { organisationId: d.organisationId } : {}), personIds: d.personIds };
  const completedAt = d.done ? (prev?.completedAt ?? meta.now) : undefined;
  return {
    id: prev?.id ?? meta.id,
    text: d.text.trim(),
    ...(d.description.trim() ? { description: d.description.trim() } : {}),
    dueDate: d.dueDate,
    ownerId: d.ownerId,
    ...(completedAt ? { completedAt } : {}),
    ...links,
    createdAt: prev?.createdAt ?? meta.now,
    createdBy: prev?.createdBy ?? '',
    ...(prev?.updatedAt ? { updatedAt: prev.updatedAt } : {}),
  };
};
