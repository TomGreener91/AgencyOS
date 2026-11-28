import { ref } from 'vue';
import { useCrmStore } from '@/stores/crm.store';
import type { CustomFieldValues, Project, StrategicValue } from '@/types';
import { missingRequiredFields } from '@/utils/customFields';
import { useConfigListsStore } from '@/stores/configLists.store';

export type ProjectRelationshipDraft = {
  stakeholderIds: string[];
  strategicValue?: StrategicValue;
  leadTypeId?: string;
  leadStaffId?: string;
  involvedAt: string;
  externalRef: string;
  tagIds: string[];
  fields: CustomFieldValues;
  nextStepText: string;
  nextStepDueDate: string;
  nextStepOwnerId: string;
};

const draftFrom = (p: Project): ProjectRelationshipDraft => ({
  stakeholderIds: [...(p.stakeholderIds ?? [])],
  strategicValue: p.strategicValue,
  leadTypeId: p.leadTypeId,
  leadStaffId: p.leadStaffId,
  involvedAt: p.involvedAt ?? '',
  externalRef: p.externalRef ?? '',
  tagIds: [...(p.tagIds ?? [])],
  fields: { ...(p.fields ?? {}) },
  nextStepText: p.nextStep?.text ?? '',
  nextStepDueDate: p.nextStep?.dueDate ?? '',
  nextStepOwnerId: p.nextStep?.ownerId ?? '',
});

/**
 * Validates and saves a project's relationship fields (people, pursuit details, next step) from the form.
 */
export const useProjectRelationshipForm = () => {
  const crmStore = useCrmStore();
  const draft = ref<ProjectRelationshipDraft | null>(null);
  const project = ref<Project | null>(null);
  const error = ref<string | null>(null);
  const saving = ref(false);

  /** Loads the form from a project. */
  const reset = (next: Project): void => {
    project.value = next;
    draft.value = draftFrom(next);
    error.value = null;
  };

  /** Validates and saves; resolves with the updated project or null. */
  const save = async (): Promise<Project | null> => {
    const d = draft.value;
    const prev = project.value;
    if (!d || !prev) return null;
    const text = d.nextStepText.trim();
    const missing = missingRequiredFields('project', useConfigListsStore().customFields, d.fields);
    if (missing.length) {
      error.value = `Fill in: ${missing.join(', ')}.`;
      return null;
    }
    if (text && (!d.nextStepDueDate || !d.nextStepOwnerId)) {
      error.value = 'A next step needs a due date and an owner.';
      return null;
    }
    const unchangedStep =
      prev.nextStep?.text === text && prev.nextStep.dueDate === d.nextStepDueDate;
    const record: Project = {
      ...prev,
      stakeholderIds: d.stakeholderIds,
      strategicValue: d.strategicValue,
      leadTypeId: d.leadTypeId,
      leadStaffId: d.leadStaffId,
      involvedAt: d.involvedAt || undefined,
      externalRef: d.externalRef.trim() || undefined,
      tagIds: d.tagIds,
      fields: d.fields,
      nextStep: text
        ? {
            text,
            dueDate: d.nextStepDueDate,
            ownerId: d.nextStepOwnerId,
            ...(unchangedStep && prev.nextStep?.completedAt
              ? { completedAt: prev.nextStep.completedAt }
              : {}),
          }
        : undefined,
    };
    saving.value = true;
    const result = await crmStore.saveProjectRelationship(record);
    saving.value = false;
    if (!result.ok) {
      error.value = result.error ?? 'Unable to save.';
      return null;
    }
    return record;
  };

  return { draft, error, saving, reset, save };
};
