import { computed, nextTick, ref, watch, type ComputedRef } from 'vue';

const serialise = (value: unknown): string => JSON.stringify(value) ?? '';

/**
 * Tracks whether a modal's form state differs from what it held when the modal opened,
 * so `AppModal` can ask before a close throws the edits away.
 *
 * The baseline is taken on the tick after the modal opens (and, with `ready`, once the
 * record has loaded), after the form has been reset and its fields have mounted.
 */
export const useUnsavedChanges = (
  isOpen: () => boolean,
  state: () => unknown,
  ready: () => boolean = () => true,
): { dirty: ComputedRef<boolean>; markClean: () => void } => {
  const baseline = ref<string | null>(null);
  const active = (): boolean => isOpen() && ready();

  const markClean = (): void => {
    baseline.value = serialise(state());
  };

  watch(
    active,
    async (on) => {
      baseline.value = null;
      if (!on) return;
      await nextTick();
      if (active()) markClean();
    },
    { immediate: true },
  );

  const dirty = computed(
    () => active() && baseline.value !== null && serialise(state()) !== baseline.value,
  );

  return { dirty, markClean };
};
