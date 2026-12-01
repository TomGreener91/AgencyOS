import { storeToRefs } from 'pinia';
import { computed, ref, shallowRef, watch } from 'vue';
import { useTagContext } from '@/composables/useTagContext';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
import type { Touchpoint, SelectOption } from '@/types';
import { missingRequiredFields } from '@/utils/customFields';
import { formatDateKey } from '@/utils/date';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { ancestorsOf, pathOf } from '@/utils/orgTree';
import { collectTagAlerts } from '@/utils/tags';
import {
  defaultUnitFor,
  draftFromTouchpoint,
  draftToTouchpoint,
  emptyDraft,
  validateTouchpointDraft,
  type TouchpointDraft,
} from '@/utils/touchpointForm';

/**
 * Drives the touchpoint modal: draft lifecycle, auto-chosen unit, tag alerts, options and saving.
 */
export const useTouchpointForm = () => {
  const log = useTouchpointLogStore();
  const crmStore = useCrmStore();
  const activity = useCrmActivityStore();
  const configLists = useConfigListsStore();
  const authStore = useAuthStore();
  const tagContext = useTagContext();
  const { isOpen, prefill, editingId } = storeToRefs(log);
  const { people, personLookup, orgIndex, projects } = storeToRefs(crmStore);

  const draft = ref<TouchpointDraft>(emptyDraft({}, formatDateKey(new Date()), ''));
  const errors = ref<string[]>([]);
  const saving = ref(false);
  const externalNamesText = ref('');

  const staffId = computed(() => authStore.currentUser?.id ?? '');
  const isEditing = computed(() => Boolean(editingId.value));
  const prev = shallowRef<Touchpoint>();
  const loading = ref(false);

  /** Loads the edited touchpoint and its actions into the draft; closes the modal when it's gone. */
  let request = 0;

  const loadExisting = async (touchpointId: string): Promise<boolean> => {
    const ticket = (request += 1);
    loading.value = true;
    try {
      const [existing, existingActions] = await Promise.all([
        activity.touchpoint(touchpointId),
        activity.actionsFor([touchpointId]),
      ]);
      if (ticket !== request || editingId.value !== touchpointId) return false;
      if (!existing) {
        useToastStore().error('That touchpoint no longer exists.');
        log.close();
        return false;
      }
      prev.value = existing;
      draft.value = draftFromTouchpoint(existing, existingActions);
      return true;
    } catch (err: unknown) {
      if (ticket !== request) return false;
      logger.error('[crm] touchpoint load failed', err);
      useToastStore().error('Unable to load the touchpoint.');
      log.close();
      return false;
    } finally {
      if (ticket === request) loading.value = false;
    }
  };

  watch(isOpen, async (open) => {
    request += 1;
    loading.value = false;
    if (!open) return;
    void crmStore.ensureLoaded();
    errors.value = [];
    prev.value = undefined;
    const defaultType = configLists.items('touchpointTypes')[0]?.id;
    if (!editingId.value) {
      draft.value = emptyDraft(
        prefill.value,
        formatDateKey(new Date()),
        staffId.value,
        defaultType,
      );
      if (!draft.value.organisationIdTouched) {
        draft.value.organisationId = defaultUnitFor(
          draft.value.personIds,
          personLookup.value,
          orgIndex.value,
        );
      }
    } else if (!(await loadExisting(editingId.value))) {
      return;
    }
    externalNamesText.value = draft.value.externalAttendeeNames.join(', ');
  });

  watch(
    () => [...draft.value.personIds],
    (ids) => {
      if (!draft.value.organisationIdTouched) {
        draft.value.organisationId = defaultUnitFor(ids, personLookup.value, orgIndex.value);
      }
    },
  );

  watch(externalNamesText, (text) => {
    draft.value.externalAttendeeNames = [
      ...new Set(
        text
          .split(',')
          .map((n) => n.trim())
          .filter(Boolean),
      ),
    ];
  });

  /**
   * Records a manual unit choice so it stops following the selected people.
   */
  const setUnit = (id: string | undefined): void => {
    draft.value.organisationId = id;
    draft.value.organisationIdTouched = true;
  };

  const alertTagIds = computed(() => {
    const unitIds = [
      ...draft.value.personIds.map((id) => personLookup.value.get(id)?.organisationId),
      draft.value.organisationId,
    ].filter((id): id is string => Boolean(id));
    const unitTags = unitIds.flatMap((id) =>
      [...ancestorsOf(id, orgIndex.value), orgIndex.value.byId.get(id)].flatMap(
        (u) => u?.tagIds ?? [],
      ),
    );
    const personTags = draft.value.personIds.flatMap(
      (id) => personLookup.value.get(id)?.tagIds ?? [],
    );
    return [...personTags, ...unitTags];
  });
  const alerts = computed(() => collectTagAlerts(alertTagIds.value, tagContext.value));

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
  const shownProjectOptions = computed<SelectOption[]>(() =>
    projects.value
      .map((p) => ({
        id: p.id,
        label: p.name,
        subLabel: `${p.closureType ?? p.status} · ${pathOf(p.organisationId, orgIndex.value)}`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  const projectOptions = computed<SelectOption[]>(() =>
    projects.value
      .filter((p) => p.status !== 'Closed' || draft.value.projectIds.includes(p.id))
      .map((p) => ({
        id: p.id,
        label: p.name,
        subLabel: `${p.status} · ${pathOf(p.organisationId, orgIndex.value)}`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  /**
   * Validates and saves the touchpoint; resolves true when the modal can close.
   */
  const save = async (): Promise<boolean> => {
    const missing = missingRequiredFields(
      'touchpoint',
      configLists.customFields,
      draft.value.fields,
    );
    errors.value = [
      ...validateTouchpointDraft(draft.value, alerts.value),
      ...(missing.length ? [`Fill in: ${missing.join(', ')}.`] : []),
    ];
    if (errors.value.length) return false;
    if (loading.value || (isEditing.value && !prev.value)) return false;
    const touchpoint = draftToTouchpoint(draft.value, {
      id: createEntityId('eng'),
      createdBy: staffId.value,
      now: new Date().toISOString(),
      prev: prev.value,
    });
    saving.value = true;
    const result = await crmStore.saveTouchpoint(touchpoint, draft.value.actions);
    saving.value = false;
    if (!result.ok) {
      errors.value = [result.error ?? 'Unable to save the touchpoint.'];
      return false;
    }
    return true;
  };

  return {
    draft,
    errors,
    saving,
    isEditing,
    loading,
    externalNamesText,
    alerts,
    peopleOptions,
    projectOptions,
    shownProjectOptions,
    currentStaffId: staffId,
    setUnit,
    save,
  };
};
