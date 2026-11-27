import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { TouchpointPrefill } from '@/utils/touchpointForm';

/**
 * Controls the single app-wide touchpoint modal so any page can open it, prefilled or for editing.
 */
export const useTouchpointLogStore = defineStore('touchpointLog', () => {
  const isOpen = ref(false);
  const prefill = ref<TouchpointPrefill>({});
  const editingId = ref<string | null>(null);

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

  return { isOpen, prefill, editingId, open, openEdit, close };
});
