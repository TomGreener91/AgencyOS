import { storeToRefs } from 'pinia';
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import { listenOwnOverdueActions } from '@/services/crmActivity.service';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import { useFeaturesStore } from '@/stores/features.store';
import { useToastStore } from '@/stores/toast.store';
import type { ActionItem } from '@/types';
import { formatDateKey } from '@/utils/date';
import { logger } from '@/utils/logger';
import { myReminders } from '@/utils/reminders';

const DATE_CHECK_MS = 60_000;

// One sign-out hook stops every reminder poll, however many components use reminders.
const activeListeners = new Set<() => void>();
const stopReminderListeners = (): void => {
  for (const stop of [...activeListeners]) stop();
};

/**
 * Exposes the signed-in user's CRM reminders from a poll of their overdue open actions (now, every five minutes and on focus).
 */
export const useCrmReminders = () => {
  const authStore = useAuthStore();
  const crmStore = useCrmStore();
  const featuresStore = useFeaturesStore();
  const { people, isLoaded } = storeToRefs(crmStore);
  const overdueActions = shallowRef<ActionItem[]>([]);
  const todayKey = ref(formatDateKey(new Date()));
  let unsubscribe: (() => void) | null = null;
  let dateTimer: ReturnType<typeof setInterval> | undefined;

  const enabled = computed(
    () => featuresStore.isEnabled('pages.crm') && authStore.hasAccess('crm', 'view'),
  );
  const staffId = computed(() => authStore.currentUser?.id);

  const stop = (): void => {
    unsubscribe?.();
    unsubscribe = null;
    activeListeners.delete(stop);
  };

  const subscribe = (): void => {
    stop();
    overdueActions.value = [];
    if (!enabled.value || !staffId.value) return;
    unsubscribe = listenOwnOverdueActions(
      staffId.value,
      todayKey.value,
      (actions) => {
        overdueActions.value = actions;
      },
      (err) => {
        logger.error('[crm] reminders listener failed', err);
        useToastStore().error('Unable to load your reminders.');
      },
    );
    activeListeners.add(stop);
    authStore.onBeforeSignOut(stopReminderListeners);
  };

  onMounted(() => {
    if (enabled.value) void crmStore.ensureLoaded();
    dateTimer = setInterval(() => {
      todayKey.value = formatDateKey(new Date());
    }, DATE_CHECK_MS);
  });

  onUnmounted(() => {
    clearInterval(dateTimer);
    stop();
  });

  watch([enabled, staffId, todayKey], subscribe, { immediate: true });

  const items = computed(() => {
    if (!enabled.value || !staffId.value || !isLoaded.value) return [];
    return myReminders(
      staffId.value,
      {
        people: people.value,
        actions: overdueActions.value,
        settings: DEFAULT_CRM_SETTINGS,
      },
      new Date(),
    );
  });

  const count = computed(() => items.value.length);

  return { enabled, items, count };
};
