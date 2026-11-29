import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useTagContext } from '@/composables/useTagContext';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
import type { SelectOption } from '@/types';
import { missingRequiredFields } from '@/utils/customFields';
import { formatDateKey } from '@/utils/date';
import { createEntityId } from '@/utils/id';
import { ancestorsOf, pathOf } from '@/utils/orgTree';
import { collectTagAlerts } from '@/utils/tags';
import {
  defaultUnitFor,
  draftFromEngagement,
  draftToEngagement,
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
  const configLists = useConfigListsStore();
  const authStore = useAuthStore();
  const tagContext = useTagContext();
  const { isOpen, prefill, editingId } = storeToRefs(log);
  const { stakeholders, stakeholderLookup, orgIndex, projects, engagementLookup, actions } =
    storeToRefs(crmStore);

  const draft = ref<TouchpointDraft>(emptyDraft({}, formatDateKey(new Date()), ''));
  const errors = ref<string[]>([]);
  const saving = ref(false);
  const externalNamesText = ref('');

  const staffId = computed(() => authStore.currentUser?.id ?? '');
  const isEditing = computed(() => Boolean(editingId.value));

  watch(isOpen, (open) => {
    if (!open) return;
    void crmStore.ensureLoaded();
    errors.value = [];
    const existing = editingId.value ? engagementLookup.value.get(editingId.value) : undefined;
    const defaultType = configLists.items('touchpointTypes')[0]?.id;
    draft.value = existing
      ? draftFromEngagement(existing, actions.value)
      : emptyDraft(prefill.value, formatDateKey(new Date()), staffId.value, defaultType);
    if (!existing && !draft.value.clientIdTouched) {
      draft.value.clientId = defaultUnitFor(
        draft.value.stakeholderIds,
        stakeholderLookup.value,
        orgIndex.value,
      );
    }
    externalNamesText.value = draft.value.externalAttendeeNames.join(', ');
  });

  watch(
    () => [...draft.value.stakeholderIds],
    (ids) => {
      if (!draft.value.clientIdTouched) {
        draft.value.clientId = defaultUnitFor(ids, stakeholderLookup.value, orgIndex.value);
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
    draft.value.clientId = id;
    draft.value.clientIdTouched = true;
  };

  const alertTagIds = computed(() => {
    const unitIds = [
      ...draft.value.stakeholderIds.map((id) => stakeholderLookup.value.get(id)?.clientId),
      draft.value.clientId,
    ].filter((id): id is string => Boolean(id));
    const unitTags = unitIds.flatMap((id) =>
      [...ancestorsOf(id, orgIndex.value), orgIndex.value.byId.get(id)].flatMap(
        (u) => u?.tagIds ?? [],
      ),
    );
    const personTags = draft.value.stakeholderIds.flatMap(
      (id) => stakeholderLookup.value.get(id)?.tagIds ?? [],
    );
    return [...personTags, ...unitTags];
  });
  const alerts = computed(() => collectTagAlerts(alertTagIds.value, tagContext.value));

  const peopleOptions = computed<SelectOption[]>(() =>
    stakeholders.value
      .filter((s) => !s.archived || draft.value.stakeholderIds.includes(s.id))
      .map((s) => ({ id: s.id, label: s.fullName, subLabel: pathOf(s.clientId, orgIndex.value) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  const shownProjectOptions = computed<SelectOption[]>(() =>
    projects.value
      .map((p) => ({
        id: p.id,
        label: p.name,
        subLabel: `${p.closureType ?? p.status} · ${pathOf(p.clientId, orgIndex.value)}`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  const projectOptions = computed<SelectOption[]>(() =>
    projects.value
      .filter((p) => p.status !== 'Closed' || draft.value.projectIds.includes(p.id))
      .map((p) => ({
        id: p.id,
        label: p.name,
        subLabel: `${p.status} · ${pathOf(p.clientId, orgIndex.value)}`,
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
    const prev = editingId.value ? engagementLookup.value.get(editingId.value) : undefined;
    const engagement = draftToEngagement(draft.value, {
      id: createEntityId('eng'),
      createdBy: staffId.value,
      now: new Date().toISOString(),
      prev,
    });
    saving.value = true;
    const result = await crmStore.saveTouchpoint(engagement, draft.value.actions);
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
