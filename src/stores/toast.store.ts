import { defineStore } from 'pinia';
import { ref } from 'vue';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

/**
 * Manages global accessible toast notifications with auto-dismissal.
 */
export const useToastStore = defineStore('toast', () => {
  const toasts = ref<ToastItem[]>([]);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  /**
   * Dismisses a toast notification by ID and clears its timeout handle.
   */
  const dismiss = (id: string): void => {
    const existingTimer = timers.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timers.delete(id);
    }
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  };

  /**
   * Queues a toast notification and schedules automatic dismissal.
   */
  const push = (message: string, variant: ToastVariant = 'info', durationMs = 4500): string => {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    toasts.value = [...toasts.value, { id, message, variant }];

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        dismiss(id);
      }, durationMs);
      timers.set(id, timer);
    }

    return id;
  };

  /**
   * Queues a success toast notification.
   */
  const success = (message: string, durationMs = 4000): string =>
    push(message, 'success', durationMs);

  /**
   * Queues an error toast notification.
   */
  const error = (message: string, durationMs = 6000): string => push(message, 'error', durationMs);

  /**
   * Queues a warning toast notification.
   */
  const warning = (message: string, durationMs = 5000): string =>
    push(message, 'warning', durationMs);

  /**
   * Queues an informational toast notification.
   */
  const info = (message: string, durationMs = 4500): string => push(message, 'info', durationMs);

  return {
    toasts,
    push,
    dismiss,
    success,
    error,
    warning,
    info,
  };
});
