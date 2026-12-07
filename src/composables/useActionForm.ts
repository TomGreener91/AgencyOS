import { storeToRefs } from 'pinia';
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import { useActivityTouchpoint } from '@/composables/useActivityRecord';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import type { ActionItem, SelectOption } from '@/types';
import {
  actionFromDraft,
  draftFromAction,
  validateActionDraft,
  type ActionFormDraft,
  type ActionPrefill,
} from '@/utils/actionForm';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { pathOf } from '@/utils/orgTree';

const MISSING_ACTION = 'That action no longer exists.';

/**
 * Drives the stand-alone action form: loads the action (or a blank one) on open, validates and saves.
 */
export const useActionForm = (
  isOpen: Ref<boolean>,
  actionId: Ref<string | undefined>,
  prefill?: Ref<ActionPrefill | undefined>,
) => {
  const crmStore = useCrmStore();
  const activity = useCrmActivityStore();
  const authStore = useAuthStore();
  const { people, orgIndex } = storeToRefs(crmStore);

  const blank = (): ActionFormDraft => ({
    text: '',
    description: '',
    dueDate: '',
    ownerId: authStore.currentUser?.id ?? '',
    ...(prefill?.value?.organisationId ? { organisationId: prefill.value.organisationId } : {}),
    personIds: [...(prefill?.value?.personIds ?? [])],
    done: false,
  });

  const draft = ref<ActionFormDraft>(blank());
  const errors = ref<string[]>([]);
  const saving = ref(false);
  const loading = ref(false);
  const editing = shallowRef<ActionItem>();
  const { record: touchpoint } = useActivityTouchpoint(computed(() => draft.value.touchpointId));

  let request = 0;

  const loadEditing = async (id: string): Promise<void> => {
    const ticket = (request += 1);
    loading.value = true;
    try {
      const found = await activity.action(id);
      if (ticket !== request) return;
      editing.value = found;
      if (found) draft.value = draftFromAction(found);
      else errors.value = [MISSING_ACTION];
    } catch (err: unknown) {
      if (ticket !== request) return;
      logger.error('[crm] action load failed', err);
      errors.value = ['Unable to load the action.'];
    } finally {
      if (ticket === request) loading.value = false;
    }
  };

  watch(isOpen, (open) => {
    request += 1;
    loading.value = false;
    if (!open) return;
    errors.value = [];
    editing.value = undefined;
    draft.value = blank();
    if (actionId.value) void loadEditing(actionId.value);
  });

  const peopleOptions = computed<SelectOption[]>(() =>
    people.value
      .filter((s) => !s.archived || draft.value.personIds.includes(s.id))
      .map((s) => ({
        id: s.id,
        label: s.fullName,
        subLabel: pathOf(s.organisationId, orgIndex.value),
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  /**
   * Validates and saves the action; resolves true when the form can close.
   */
  const save = async (): Promise<boolean> => {
    if (loading.value) return false;
    if (actionId.value && !editing.value) {
      errors.value = [MISSING_ACTION];
      return false;
    }
    errors.value = validateActionDraft(draft.value);
    const linkedElsewhere = draft.value.touchpointId !== editing.value?.touchpointId;
    if (draft.value.touchpointId && linkedElsewhere && !touchpoint.value) {
      errors.value.push('The touchpoint is still loading. Try again in a moment.');
    }
    if (errors.value.length) return false;
    saving.value = true;
    const result = await crmStore.saveAction(
      actionFromDraft(draft.value, {
        prev: editing.value,
        touchpoint: touchpoint.value,
        id: createEntityId('act'),
        now: new Date().toISOString(),
      }),
    );
    saving.value = false;
    if (!result.ok) errors.value = [result.error ?? 'Unable to save the action.'];
    return result.ok;
  };

  return { draft, errors, saving, loading, editing, touchpoint, peopleOptions, save };
};
