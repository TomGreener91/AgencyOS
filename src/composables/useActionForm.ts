import { storeToRefs } from 'pinia';
import { computed, ref, watch, type Ref } from 'vue';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { SelectOption } from '@/types';
import {
  actionFromDraft,
  draftFromAction,
  validateActionDraft,
  type ActionFormDraft,
} from '@/utils/actionForm';
import { createEntityId } from '@/utils/id';
import { pathOf } from '@/utils/orgTree';

/**
 * Drives the stand-alone action form: loads the action (or a blank one) on open, validates and saves.
 */
export const useActionForm = (isOpen: Ref<boolean>, actionId: Ref<string | undefined>) => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { actionLookup, engagementLookup, stakeholders, orgIndex } = storeToRefs(crmStore);

  const blank = (): ActionFormDraft => ({
    text: '',
    dueDate: '',
    ownerId: authStore.currentUser?.id ?? '',
    stakeholderIds: [],
    done: false,
  });

  const draft = ref<ActionFormDraft>(blank());
  const errors = ref<string[]>([]);
  const saving = ref(false);

  const editing = computed(() =>
    actionId.value ? actionLookup.value.get(actionId.value) : undefined,
  );
  const touchpoint = computed(() =>
    editing.value?.touchpointId
      ? engagementLookup.value.get(editing.value.touchpointId)
      : undefined,
  );

  watch(isOpen, (open) => {
    if (!open) return;
    errors.value = [];
    draft.value = editing.value ? draftFromAction(editing.value) : blank();
  });

  const peopleOptions = computed<SelectOption[]>(() =>
    stakeholders.value
      .filter((s) => !s.archived || draft.value.stakeholderIds.includes(s.id))
      .map((s) => ({ id: s.id, label: s.fullName, subLabel: pathOf(s.clientId, orgIndex.value) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  /**
   * Validates and saves the action; resolves true when the form can close.
   */
  const save = async (): Promise<boolean> => {
    errors.value = validateActionDraft(draft.value);
    if (errors.value.length) return false;
    saving.value = true;
    const result = await crmStore.saveAction(
      actionFromDraft(draft.value, {
        prev: editing.value,
        id: createEntityId('act'),
        now: new Date().toISOString(),
      }),
    );
    saving.value = false;
    if (!result.ok) errors.value = [result.error ?? 'Unable to save the action.'];
    return result.ok;
  };

  return { draft, errors, saving, editing, touchpoint, peopleOptions, save };
};
