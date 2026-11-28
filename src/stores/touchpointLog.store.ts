import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { TouchpointPrefill } from '@/utils/touchpointForm';

/**
 * Controls the app-wide touchpoint modals so any page can log, view or edit a touchpoint.
 */
export const useTouchpointLogStore = defineStore('touchpointLog', () => {
  const isOpen = ref(false);
  const prefill = ref<TouchpointPrefill>({});
  const editingId = ref<string | null>(null);
  const viewingId = ref<string | null>(null);

  /**
   * Opens the modal for a new touchpoint, optionally prefilled with people, a unit or opportunities.
   */
  const open = (initial: TouchpointPrefill = {}): void => {
    prefill.value = initial;
    editingId.value = null;
    isOpen.value = true;
  };

  /**
   * Opens the modal to edit an existing touchpoint.
   */
  const openEdit = (id: string): void => {
    viewingId.value = null;
    prefill.value = {};
    editingId.value = id;
    isOpen.value = true;
  };

  /**
   * Closes the modal.
   */
  const close = (): void => {
    isOpen.value = false;
  };

  /**
   * Opens the read-only view of a touchpoint.
   */
  const openView = (id: string): void => {
    viewingId.value = id;
  };

  /**
   * Closes the read-only view.
   */
  const closeView = (): void => {
    viewingId.value = null;
  };

  return { isOpen, prefill, editingId, viewingId, open, openEdit, close, openView, closeView };
});
