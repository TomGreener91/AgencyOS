<template>
  <ActionViewModal
    :action="viewing"
    :can-edit="canEdit"
    @close="viewing = null"
    @edit="editFromView"
    @delete="deleteFromView"
    @changed="viewing = $event"
  />
  <ActionFormModal
    :is-open="formOpen"
    :action-id="editingId"
    :prefill="prefill"
    @close="formOpen = false"
  />
  <AppConfirmModal
    :is-open="Boolean(deleteTarget)"
    title="Delete action"
    :message="`Delete “${deleteTarget?.text}”? This can't be undone.`"
    confirm-label="Delete"
    variant="danger"
    @confirm="confirmDelete"
    @cancel="deleteTarget = null"
  />
</template>

<script setup lang="ts">
  import { ref } from 'vue';
  import ActionFormModal from '@/components/crm/actions/ActionFormModal.vue';
  import ActionViewModal from '@/components/crm/actions/ActionViewModal.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ActionItem } from '@/types';
  import type { ActionPrefill } from '@/utils/actionForm';

  defineProps<{
    canEdit: boolean;
    /** Organisation and people a new action starts with, e.g. the page it was added from. */
    prefill?: ActionPrefill;
  }>();

  const crmStore = useCrmStore();
  const viewing = ref<ActionItem | null>(null);
  const formOpen = ref(false);
  const editingId = ref<string>();
  const deleteTarget = ref<ActionItem | null>(null);

  /** Opens an action's read view. */
  const openView = (action: ActionItem): void => {
    viewing.value = action;
  };

  /** Opens the form for a new action, or for editing the given one. */
  const openForm = (actionId?: string): void => {
    editingId.value = actionId;
    formOpen.value = true;
  };

  const editFromView = (actionId: string): void => {
    viewing.value = null;
    openForm(actionId);
  };

  const deleteFromView = (action: ActionItem): void => {
    viewing.value = null;
    deleteTarget.value = action;
  };

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget.value) return;
    await crmStore.deleteAction(deleteTarget.value.id);
    deleteTarget.value = null;
  };

  defineExpose({ openView, openForm });
</script>
