import { storeToRefs } from 'pinia';
import { computed, ref } from 'vue';
import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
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
  const { engagementLookup, stakeholderLookup, opportunityLookup, orgIndex } =
    storeToRefs(crmStore);
  const { staffName } = useStakeholderLabels();
  const update = ref('');
  const saving = ref(false);

  const engagement = computed(() =>
    viewingId.value ? engagementLookup.value.get(viewingId.value) : undefined,
  );
  const type = computed(() =>
    engagement.value?.typeId
      ? configLists.lookup('touchpointTypes').get(engagement.value.typeId)
      : undefined,
  );
  const unitPath = computed(() =>
    engagement.value?.clientId ? pathOf(engagement.value.clientId, orgIndex.value) : '',
  );
  const people = computed(() => [
    ...(engagement.value?.stakeholderIds ?? []).map((id) => ({
      id,
      name: stakeholderLookup.value.get(id)?.fullName ?? 'Someone',
    })),
    ...(engagement.value?.externalAttendeeNames ?? []).map((name) => ({ id: undefined, name })),
  ]);
  const team = computed(() =>
    (engagement.value?.internalAttendeeIds ?? []).map((id) => staffName(id) ?? 'Unknown'),
  );
  const opportunities = computed(() =>
    (engagement.value?.opportunityIds ?? []).flatMap((id) => {
      const o = opportunityLookup.value.get(id);
      return o ? [o] : [];
    }),
  );
  const canEdit = computed(
    () =>
      authStore.hasAccess('engagements', 'create') || authStore.hasAccess('engagements', 'edit'),
  );
  const personName = (id: string): string => stakeholderLookup.value.get(id)?.fullName ?? 'Someone';
  const stageName = (id: string): string =>
    configLists.lookup('journeyStages').get(id)?.name ?? 'a new stage';

  /** Appends the typed update to the touchpoint's notes and saves it. */
  const addUpdate = async (): Promise<void> => {
    const current = engagement.value;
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
    if (engagement.value) log.openEdit(engagement.value.id);
  };

  return {
    engagement,
    type,
    unitPath,
    people,
    team,
    opportunities,
    canEdit,
    update,
    saving,
    personName,
    stageName,
    staffName,
    addUpdate,
    edit,
    close: log.closeView,
  };
};
