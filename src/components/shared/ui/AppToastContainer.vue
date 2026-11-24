<template>
  <Teleport to="body">
    <div
      class="pointer-events-none fixed end-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2 ps-4 sm:ps-0"
      aria-live="polite"
      aria-atomic="false"
    >
      <TransitionGroup
        enter-active-class="motion-safe:transition motion-safe:duration-200"
        enter-from-class="opacity-0 translate-y-2"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="motion-safe:transition motion-safe:duration-150"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0 translate-y-1"
      >
        <div
          v-for="toast in toasts"
          :key="toast.id"
          :role="toast.variant === 'error' || toast.variant === 'warning' ? 'alert' : 'status'"
          class="pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg"
          :class="variantClasses(toast.variant)"
        >
          <component
            :is="variantIcon(toast.variant)"
            class="mt-0.5 h-5 w-5 shrink-0"
            aria-hidden="true"
          />
          <p class="flex-1 text-sm font-medium">{{ toast.message }}</p>
          <button
            type="button"
            aria-label="Dismiss notification"
            class="rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
            @click="toastStore.dismiss(toast.id)"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
  import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import type { Component } from 'vue';
  import { useToastStore, type ToastVariant } from '@/stores/toast.store';

  const toastStore = useToastStore();
  const { toasts } = storeToRefs(toastStore);

  const variantClasses = (variant: ToastVariant): string => {
    switch (variant) {
      case 'success':
        return 'border-emerald-200 bg-emerald-50 text-emerald-900';
      case 'error':
        return 'border-red-200 bg-red-50 text-red-900';
      case 'warning':
        return 'border-amber-200 bg-amber-50 text-amber-900';
      case 'info':
      default:
        return 'border-blue-200 bg-blue-50 text-blue-900';
    }
  };

  const variantIcon = (variant: ToastVariant): Component => {
    switch (variant) {
      case 'success':
        return CheckCircle2;
      case 'error':
        return AlertCircle;
      case 'warning':
        return AlertTriangle;
      case 'info':
      default:
        return Info;
    }
  };
</script>
