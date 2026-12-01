import { storeToRefs } from 'pinia';
import { onMounted, ref, watch, type Ref } from 'vue';
import { countFieldUsage } from '@/services/crmActivity.service';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useToastStore } from '@/stores/toast.store';
import type { CustomFieldDefinition, TaggableEntity } from '@/types';
import { customFieldListKey, fieldUsage } from '@/utils/customFields';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { normaliseSearchText } from '@/utils/text';

/** How many records answer a field, and how many hold several values for it. */
export type FieldUsage = { records: number; multiValued: number };

export type CustomFieldDraft = Omit<CustomFieldDefinition, 'id' | 'order'> & { id?: string };

const blankDraft = (): CustomFieldDraft => ({
  name: '',
  kind: 'single',
  appliesTo: ['stakeholder'],
  required: false,
  filterable: true,
  showOnCards: false,
  reportable: true,
  inheritInTree: false,
});

/**
 * Creates, edits, archives and deletes custom fields, guarding changes that would lose answers.
 */
export const useCustomFieldAdmin = () => {
  const store = useConfigListsStore();
  const crmStore = useCrmStore();
  const { stakeholders, clients, projects } = storeToRefs(crmStore);
  const saving = ref(false);

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  /**
   * Counts the people, units and projects in memory that answer a field, plus the touchpoints by
   * count(). A failed count shows a toast and rejects, so no caller treats the field as unused.
   */
  const usageOf = async (fieldId: string): Promise<FieldUsage> => {
    const reference = fieldUsage(fieldId, [
      ...stakeholders.value,
      ...clients.value,
      ...projects.value,
    ]);
    try {
      const touchpoints = await countFieldUsage(fieldId);
      return {
        records: reference.records + touchpoints.records,
        multiValued: reference.multiValued + touchpoints.multiValued,
      };
    } catch (err: unknown) {
      logger.error('[crm] field usage count failed', err);
      useToastStore().error('Unable to check how this field is used.');
      throw err;
    }
  };

  /** Keeps the usage of the given field current; undefined until counted or when there is no field. */
  const useFieldUsage = (fieldId: Ref<string | undefined>): Ref<FieldUsage | undefined> => {
    const usage = ref<FieldUsage>();
    let ticket = 0;
    watch(
      fieldId,
      async (id) => {
        const request = (ticket += 1);
        usage.value = undefined;
        if (!id) return;
        try {
          const counted = await usageOf(id);
          if (request === ticket) usage.value = counted;
        } catch {
          // usageOf has already shown the failure.
        }
      },
      { immediate: true },
    );
    return usage;
  };

  /** A blank draft, or a copy of an existing field. */
  const draftFor = (field?: CustomFieldDefinition): CustomFieldDraft =>
    field ? { ...field, appliesTo: [...field.appliesTo] } : blankDraft();

  /** Validates and saves a field; resolves with an error message or null. */
  const save = async (draft: CustomFieldDraft): Promise<string | null> => {
    const name = draft.name.trim().replace(/\s+/g, ' ');
    if (!name) return 'Name is required.';
    if (draft.appliesTo.length === 0) return 'Choose at least one record type.';
    const clash = store.customFields.find(
      (f) => f.id !== draft.id && normaliseSearchText(f.name) === normaliseSearchText(name),
    );
    if (clash) return 'A field with this name already exists.';
    const existing = draft.id ? store.customFields.find((f) => f.id === draft.id) : undefined;
    if (existing?.kind === 'multi' && draft.kind === 'single') {
      const usage = await usageOf(existing.id).catch(() => undefined);
      if (!usage) return 'Unable to check how this field is used.';
      if (usage.multiValued) {
        return 'Some records hold several values for this field, so it must stay multiple choice.';
      }
    }
    const appliesToOrganisations = draft.appliesTo.includes('organisation');
    const field: CustomFieldDefinition = {
      ...draft,
      id: existing?.id ?? createEntityId('fld'),
      name,
      inheritInTree: appliesToOrganisations && Boolean(draft.inheritInTree),
      order: existing?.order ?? store.customFields.length + 1,
    };
    saving.value = true;
    const result = await store.saveField(field);
    saving.value = false;
    return result.ok ? null : (result.error ?? 'Unable to save.');
  };

  /** Archives a field (or restores it); archived fields disappear from forms and filters. */
  const setArchived = async (field: CustomFieldDefinition, archived: boolean): Promise<void> => {
    await store.saveField({ ...field, archived });
  };

  /** Deletes a field that no record uses; returns false when it is in use. */
  const remove = async (field: CustomFieldDefinition): Promise<boolean> => {
    const usage = await usageOf(field.id).catch(() => undefined);
    if (!usage || usage.records > 0) return false;
    const result = await store.deleteField(field.id);
    return result.ok;
  };

  /** The list key that holds a field's values. */
  const valuesKey = (field: CustomFieldDefinition) => customFieldListKey(field.id);

  return { saving, usageOf, useFieldUsage, draftFor, save, setArchived, remove, valuesKey };
};

export const RECORD_TYPES: Array<{ value: TaggableEntity; label: string }> = [
  { value: 'stakeholder', label: 'People' },
  { value: 'organisation', label: 'Organisations' },
  { value: 'project', label: 'Projects' },
  { value: 'touchpoint', label: 'Touchpoints' },
];
