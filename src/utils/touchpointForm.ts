import type { ActionItem, CustomFieldValues, Engagement, ResourceLink, Stakeholder } from '@/types';
import type { ActionDraft } from '@/utils/crmWrites';
import { lowestCommonAncestor, type OrgIndex } from '@/utils/orgTree';
import { hasDangerAlert, type TagAlert } from '@/utils/tags';

export type TouchpointPrefill = {
  stakeholderIds?: string[];
  clientId?: string;
  projectIds?: string[];
};

export type TouchpointDraft = {
  id?: string;
  date: string;
  typeId: string;
  subject: string;
  notes: string;
  stakeholderIds: string[];
  externalAttendeeNames: string[];
  internalAttendeeIds: string[];
  clientId?: string;
  clientIdTouched: boolean;
  projectIds: string[];
  shownProjectIds: string[];
  actions: ActionDraft[];
  links: ResourceLink[];
  tagIds: string[];
  fields: CustomFieldValues;
  alertAcknowledged: boolean;
};

/**
 * Builds a blank touchpoint draft for today, prefilled from where the form was opened.
 */
export const emptyDraft = (
  prefill: TouchpointPrefill,
  today: string,
  currentStaffId: string,
  defaultTypeId = '',
): TouchpointDraft => ({
  date: today,
  typeId: defaultTypeId,
  subject: '',
  notes: '',
  stakeholderIds: [...(prefill.stakeholderIds ?? [])],
  externalAttendeeNames: [],
  internalAttendeeIds: [currentStaffId],
  clientId: prefill.clientId,
  clientIdTouched: Boolean(prefill.clientId),
  projectIds: [...(prefill.projectIds ?? [])],
  shownProjectIds: [],
  actions: [],
  links: [],
  tagIds: [],
  fields: {},
  alertAcknowledged: false,
});

/**
 * Turns a saved touchpoint back into an editable draft.
 */
export const draftFromEngagement = (
  e: Engagement,
  actions: ActionItem[] = [],
): TouchpointDraft => ({
  id: e.id,
  date: e.date,
  typeId: e.typeId ?? '',
  subject: e.subject,
  notes: e.notes,
  stakeholderIds: [...(e.stakeholderIds ?? [])],
  externalAttendeeNames: [...e.externalAttendeeNames],
  internalAttendeeIds: [...e.internalAttendeeIds],
  clientId: e.clientId || undefined,
  clientIdTouched: true,
  projectIds: [...(e.projectIds ?? [])],
  shownProjectIds: [...(e.shownProjectIds ?? [])],
  actions: actions
    .filter((a) => a.touchpointId === e.id)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((a) => ({
      id: a.id,
      text: a.text,
      dueDate: a.dueDate,
      ownerId: a.ownerId,
      ...(a.completedAt ? { completedAt: a.completedAt } : {}),
    })),
  links: [...(e.links ?? [])],
  tagIds: [...(e.tagIds ?? [])],
  fields: { ...(e.fields ?? {}) },
  alertAcknowledged: Boolean(e.alertAcknowledged),
});

/**
 * Suggests the unit to log against: the deepest unit containing every selected person.
 */
export const defaultUnitFor = (
  stakeholderIds: string[],
  stakeholders: Map<string, Stakeholder>,
  index: OrgIndex,
): string | undefined => {
  const units = [
    ...new Set(
      stakeholderIds
        .map((id) => stakeholders.get(id)?.clientId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  return units.length ? lowestCommonAncestor(units, index) : undefined;
};

/**
 * Lists problems that block saving a touchpoint, in form order.
 */
export const validateTouchpointDraft = (d: TouchpointDraft, alerts: TagAlert[]): string[] => {
  const errors: string[] = [];
  if (!d.date) errors.push('Date is required.');
  if (!d.typeId) errors.push('Choose a touchpoint type.');
  if (!d.subject.trim()) errors.push('Subject is required.');
  if (d.stakeholderIds.length === 0 && d.externalAttendeeNames.length === 0) {
    errors.push('Add at least one person.');
  }
  if (!d.notes.trim()) errors.push('Notes are required.');
  if (d.actions.some((a) => a.text.trim() && (!a.dueDate || !a.ownerId))) {
    errors.push('Each action needs a due date and an owner.');
  }
  if (hasDangerAlert(alerts) && !d.alertAcknowledged) {
    errors.push('Confirm you have approval to engage despite the alert.');
  }
  return errors;
};

/**
 * Converts a draft into a touchpoint record, keeping audit fields and completion state from the previous version.
 */
export const draftToEngagement = (
  d: TouchpointDraft,
  meta: {
    id: string;
    createdBy: string;
    now: string;
    prev?: Engagement;
  },
): Engagement => {
  const { prev } = meta;
  return {
    id: prev?.id ?? meta.id,
    clientId: d.clientId ?? '',
    date: d.date,
    typeId: d.typeId,
    subject: d.subject.trim(),
    notes: d.notes.trim(),
    internalAttendeeIds: d.internalAttendeeIds,
    externalAttendeeNames: d.externalAttendeeNames,
    stakeholderIds: d.stakeholderIds,
    projectIds: d.projectIds,
    ...(d.shownProjectIds.length ? { shownProjectIds: d.shownProjectIds } : {}),
    links: d.links,
    ...(d.tagIds.length ? { tagIds: d.tagIds } : {}),
    ...(Object.keys(d.fields).length ? { fields: d.fields } : {}),
    ...(d.alertAcknowledged ? { alertAcknowledged: true } : {}),
    createdAt: prev?.createdAt ?? meta.now,
    createdBy: prev?.createdBy ?? meta.createdBy,
    ...(prev ? { updatedAt: meta.now } : {}),
  };
};
