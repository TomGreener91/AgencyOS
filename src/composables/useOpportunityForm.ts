import { ref } from 'vue';
import { useCrmStore } from '@/stores/crm.store';
import type { Opportunity, OpportunityStrategicValue } from '@/types';
import { createEntityId } from '@/utils/id';

export type OpportunityDraft = {
  name: string;
  description: string;
  clientId?: string;
  stageId: string;
  strategicValue: OpportunityStrategicValue;
  valueScore?: number;
  estimatedValue: string;
  leadStaffId?: string;
  stakeholderIds: string[];
  involvedAt: string;
  externalRef: string;
  sectorId?: string;
  marketId?: string;
  regionId?: string;
  tagIds: string[];
  nextStepText: string;
  nextStepDueDate: string;
  nextStepOwnerId: string;
  notes: string;
};

/**
 * Validates and saves an opportunity from the form, preserving fields the form does not edit.
 */
export const useOpportunityForm = () => {
  const crmStore = useCrmStore();
  const draft = ref<OpportunityDraft>(blank());
  const editing = ref<Opportunity | null>(null);
  const error = ref<string | null>(null);
  const saving = ref(false);

  function blank(
    preset: { clientId?: string; stakeholderIds?: string[]; stageId?: string } = {},
  ): OpportunityDraft {
    return {
      name: '',
      description: '',
      clientId: preset.clientId,
      stageId: preset.stageId ?? '',
      strategicValue: 'medium',
      estimatedValue: '',
      stakeholderIds: [...(preset.stakeholderIds ?? [])],
      involvedAt: '',
      externalRef: '',
      tagIds: [],
      nextStepText: '',
      nextStepDueDate: '',
      nextStepOwnerId: '',
      notes: '',
    };
  }

  /**
   * Resets the form for a new opportunity (with presets) or for editing an existing one.
   */
  const reset = (
    opportunity: Opportunity | null,
    preset: { clientId?: string; stakeholderIds?: string[]; stageId?: string } = {},
  ): void => {
    editing.value = opportunity;
    error.value = null;
    draft.value = opportunity
      ? {
          name: opportunity.name,
          description: opportunity.description ?? '',
          clientId: opportunity.clientId,
          stageId: opportunity.stageId,
          strategicValue: opportunity.strategicValue,
          valueScore: opportunity.valueScore,
          estimatedValue: opportunity.estimatedValue?.toString() ?? '',
          leadStaffId: opportunity.leadStaffId,
          stakeholderIds: [...opportunity.stakeholderIds],
          involvedAt: opportunity.involvedAt ?? '',
          externalRef: opportunity.externalRef ?? '',
          sectorId: opportunity.sectorId,
          marketId: opportunity.marketId,
          regionId: opportunity.regionId,
          tagIds: [...opportunity.tagIds],
          nextStepText: opportunity.nextStep?.text ?? '',
          nextStepDueDate: opportunity.nextStep?.dueDate ?? '',
          nextStepOwnerId: opportunity.nextStep?.ownerId ?? '',
          notes: opportunity.notes ?? '',
        }
      : blank(preset);
  };

  /**
   * Validates and saves; resolves with the saved id or null.
   */
  const save = async (): Promise<string | null> => {
    const d = draft.value;
    const estimate = d.estimatedValue.trim() === '' ? undefined : Number(d.estimatedValue);
    if (!d.name.trim()) error.value = 'Name is required.';
    else if (!d.stageId) error.value = 'Choose a stage.';
    else if (estimate !== undefined && (!Number.isFinite(estimate) || estimate < 0)) {
      error.value = 'Estimated value must be a positive number.';
    } else if (d.nextStepText.trim() && (!d.nextStepDueDate || !d.nextStepOwnerId)) {
      error.value = 'A next step needs a due date and an owner.';
    } else error.value = null;
    if (error.value) return null;

    const prev = editing.value;
    const text = d.nextStepText.trim();
    const keepCompletion = prev?.nextStep?.completedAt && prev.nextStep.text === text;
    const record: Opportunity = {
      ...(prev ?? {
        id: createEntityId('opp'),
        projectIds: [],
        createdAt: '',
        createdBy: '',
        updatedAt: '',
      }),
      name: d.name.trim(),
      description: d.description.trim() || undefined,
      clientId: d.clientId,
      stageId: d.stageId,
      strategicValue: d.strategicValue,
      valueScore: d.valueScore,
      estimatedValue: estimate,
      leadStaffId: d.leadStaffId,
      stakeholderIds: d.stakeholderIds,
      involvedAt: d.involvedAt || undefined,
      externalRef: d.externalRef.trim() || undefined,
      sectorId: d.sectorId,
      marketId: d.marketId,
      regionId: d.regionId,
      tagIds: d.tagIds,
      nextStep: text
        ? {
            text,
            dueDate: d.nextStepDueDate,
            ownerId: d.nextStepOwnerId,
            ...(keepCompletion ? { completedAt: prev?.nextStep?.completedAt } : {}),
          }
        : undefined,
      notes: d.notes.trim() || undefined,
    };
    saving.value = true;
    const result = await crmStore.saveOpportunity(record);
    saving.value = false;
    if (!result.ok) {
      error.value = result.error ?? 'Unable to save.';
      return null;
    }
    return record.id;
  };

  return { draft, editing, error, saving, reset, save };
};
