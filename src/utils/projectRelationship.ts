import type { CustomFieldDefinition, CustomFieldValues, Project, StrategicValue } from '@/types';
import { missingRequiredFields } from '@/utils/customFields';

/** The relationship fields the project forms edit: who it came from and how it is pursued. */
export type ProjectRelationshipDraft = {
  personIds: string[];
  strategicValue?: StrategicValue;
  leadStaffId?: string;
  tagIds: string[];
  fields: CustomFieldValues;
};

/** A form draft from a project, or an empty one for a new project. */
export const relationshipDraftFrom = (p?: Project): ProjectRelationshipDraft => ({
  personIds: [...(p?.personIds ?? [])],
  strategicValue: p?.strategicValue,
  leadStaffId: p?.leadStaffId,
  tagIds: [...(p?.tagIds ?? [])],
  fields: { ...(p?.fields ?? {}) },
});

/** Why the draft cannot be saved: no person, or a required custom field left empty; null when it can. */
export const relationshipDraftError = (
  d: ProjectRelationshipDraft,
  customFields: CustomFieldDefinition[],
): string | null => {
  if (d.personIds.length === 0) return 'Add at least one person the project came through.';
  const missing = missingRequiredFields('project', customFields, d.fields);
  return missing.length ? `Fill in: ${missing.join(', ')}.` : null;
};

/** The project fields a draft sets, with empty choices cleared. */
export const relationshipFieldsOf = (
  d: ProjectRelationshipDraft,
): Pick<Project, 'personIds' | 'strategicValue' | 'leadStaffId' | 'tagIds' | 'fields'> => ({
  personIds: [...d.personIds],
  strategicValue: d.strategicValue || undefined,
  leadStaffId: d.leadStaffId || undefined,
  tagIds: [...d.tagIds],
  fields: { ...d.fields },
});
