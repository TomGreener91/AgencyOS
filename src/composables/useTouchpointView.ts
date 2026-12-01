import { storeToRefs } from 'pinia';
import { computed, ref } from 'vue';
import { useActivityTouchpoint } from '@/composables/useActivityRecord';
import { usePersonLabels } from '@/composables/usePersonLabels';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
import { pathOf } from '@/utils/orgTree';
import { appendNoteUpdate } from '@/utils/touchpointNotes';

/**
 * Backs the read-only touchpoint view: resolved labels for the open touchpoint and a quick "add an update" action.
 */
export const useTouchpointView = () => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const configLists = useConfigListsStore();
  const log = useTouchpointLogStore();
  const { viewingId } = storeToRefs(log);
  const { personLookup, projectLookup, orgIndex } = storeToRefs(crmStore);
  const { staffName } = usePersonLabels();
  const update = ref('');
  const saving = ref(false);

  const { record: touchpoint, loading } = useActivityTouchpoint(viewingId);
  const type = computed(() =>
    touchpoint.value?.typeId
      ? configLists.lookup('touchpointTypes').get(touchpoint.value.typeId)
      : undefined,
  );
  const unitPath = computed(() =>
    touchpoint.value?.organisationId ? pathOf(touchpoint.value.organisationId, orgIndex.value) : '',
  );
  const people = computed(() => [
    ...(touchpoint.value?.personIds ?? []).map((id) => ({
      id,
      name: personLookup.value.get(id)?.fullName ?? 'Someone',
    })),
    ...(touchpoint.value?.externalAttendeeNames ?? []).map((name) => ({ id: undefined, name })),
  ]);
  const team = computed(() =>
    (touchpoint.value?.internalAttendeeIds ?? []).map((id) => staffName(id) ?? 'Unknown'),
  );
  const projectsFrom = (ids: string[] | undefined) =>
    (ids ?? []).flatMap((id) => {
      const p = projectLookup.value.get(id);
      return p ? [p] : [];
    });
  const projects = computed(() => projectsFrom(touchpoint.value?.projectIds));
  const shownProjects = computed(() => projectsFrom(touchpoint.value?.shownProjectIds));
  const canEdit = computed(
    () =>
      authStore.hasAccess('touchpoints', 'create') || authStore.hasAccess('touchpoints', 'edit'),
  );

  /** Appends the typed update to the touchpoint's notes and saves it. */
  const addUpdate = async (): Promise<void> => {
    const current = touchpoint.value;
    if (!current || !update.value.trim() || saving.value) return;
    saving.value = true;
    const author = authStore.currentUser?.fullName ?? 'Unknown';
    const notes = appendNoteUpdate(current.notes, update.value, author, new Date());
    const result = await crmStore.saveTouchpoint({ ...current, notes });
    if (result.ok) update.value = '';
    saving.value = false;
  };

  /** Switches from the view to the edit form. */
  const edit = (): void => {
    if (touchpoint.value) log.openEdit(touchpoint.value.id);
  };

  return {
    touchpoint,
    loading,
    type,
    unitPath,
    people,
    team,
    projects,
    shownProjects,
    canEdit,
    update,
    saving,
    staffName,
    addUpdate,
    edit,
    close: log.closeView,
  };
};
