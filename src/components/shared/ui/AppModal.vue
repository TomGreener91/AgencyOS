<template>
  <Teleport to="body">
    <Transition
      enter-active-class="motion-safe:transition-opacity motion-safe:duration-200"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="motion-safe:transition-opacity motion-safe:duration-150"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          role="presentation"
          class="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
          @click="handleBackdropClick"
        />

        <div
          ref="dialogRef"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          tabindex="-1"
          class="relative z-10 my-auto flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl bg-white shadow-2xl outline-none"
          :class="maxWidth"
        >
          <div
            class="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 bg-white p-6"
          >
            <div class="min-w-0 flex-1">
              <h2 :id="titleId" class="text-xl font-bold tracking-tight text-slate-900">
                {{ title }}
              </h2>
              <slot name="header-extra" />
            </div>
            <button
              ref="closeButtonRef"
              type="button"
              aria-label="Close modal"
              class="focus-visible:ring-primary rounded-full p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:outline-none"
              @click="requestClose"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div class="no-scrollbar flex-1 overflow-y-auto p-6 md:p-8">
            <slot :request-close="requestClose" />
          </div>

          <div v-if="$slots.footer" class="shrink-0 border-t border-slate-100 bg-slate-50/70 p-6">
            <slot name="footer" :request-close="requestClose" />
          </div>
        </div>
      </div>
    </Transition>

    <AppConfirmModal
      v-if="dirty || discardPromptOpen"
      :is-open="discardPromptOpen"
      title="Discard changes?"
      message="You have unsaved changes. If you close this now, they will be lost."
      confirm-label="Discard changes"
      cancel-label="Keep editing"
      variant="warning"
      @confirm="discard"
      @cancel="discardPromptOpen = false"
    />
  </Teleport>
</template>

<script setup lang="ts">
  import { X } from 'lucide-vue-next';
  import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';

  const props = withDefaults(
    defineProps<{
      isOpen: boolean;
      title: string;
      maxWidth?: string;
      closeOnBackdrop?: boolean;
      /** Unsaved edits: closing by X, Escape, backdrop or `requestClose` asks before discarding. */
      dirty?: boolean;
    }>(),
    {
      maxWidth: 'max-w-xl',
      closeOnBackdrop: true,
      dirty: false,
    },
  );

  const emit = defineEmits<{
    close: [];
  }>();

  const titleId = useId();
  const dialogRef = ref<HTMLElement | null>(null);
  const closeButtonRef = ref<HTMLButtonElement | null>(null);
  const previousActiveElement = ref<HTMLElement | null>(null);
  let previousBodyOverflow = '';
  let bodyLocked = false;
  let keyListenerAttached = false;

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');

  const lockBodyScroll = (): void => {
    if (bodyLocked) return;
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    bodyLocked = true;
  };

  const unlockBodyScroll = (): void => {
    if (!bodyLocked) return;
    document.body.style.overflow = previousBodyOverflow;
    bodyLocked = false;
  };

  const discardPromptOpen = ref(false);

  // Escape also reaches the stacked discard prompt, which handles it, so ignore it here.
  const requestClose = (): void => {
    if (discardPromptOpen.value) return;
    if (props.dirty) discardPromptOpen.value = true;
    else emit('close');
  };

  // The prompt closes first so its scroll lock and focus unwind before this dialog's.
  const discard = async (): Promise<void> => {
    discardPromptOpen.value = false;
    await nextTick();
    emit('close');
  };

  const handleBackdropClick = (): void => {
    if (props.closeOnBackdrop) {
      requestClose();
    }
  };

  const handleWindowKeydown = (event: KeyboardEvent): void => {
    if (!props.isOpen || !dialogRef.value) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
      return;
    }

    if (discardPromptOpen.value) return;

    if (event.key !== 'Tab') return;

    const focusables = Array.from(
      dialogRef.value.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);

    if (focusables.length === 0) {
      event.preventDefault();
      dialogRef.value.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const attachKeyListener = (): void => {
    if (keyListenerAttached) return;
    window.addEventListener('keydown', handleWindowKeydown);
    keyListenerAttached = true;
  };

  const detachKeyListener = (): void => {
    if (!keyListenerAttached) return;
    window.removeEventListener('keydown', handleWindowKeydown);
    keyListenerAttached = false;
  };

  watch(
    () => props.isOpen,
    async (open) => {
      if (open) {
        previousActiveElement.value =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        lockBodyScroll();
        attachKeyListener();
        await nextTick();
        if (closeButtonRef.value) {
          closeButtonRef.value.focus();
        } else {
          dialogRef.value?.focus();
        }
      } else {
        discardPromptOpen.value = false;
        detachKeyListener();
        unlockBodyScroll();
        previousActiveElement.value?.focus();
        previousActiveElement.value = null;
      }
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    detachKeyListener();
    unlockBodyScroll();
    previousActiveElement.value?.focus();
  });
</script>
