import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import { myReminders } from '@/utils/reminders';

/**
 * Exposes the signed-in user's CRM reminders, loading CRM data only for users with CRM access.
 */
export const useCrmReminders = () => {
  const authStore = useAuthStore();
  const crmStore = useCrmStore();
  const { stakeholders, engagements, opportunities, isLoaded } = storeToRefs(crmStore);
  const { crm } = storeToRefs(useSettingsStore());

  const enabled = computed(() => authStore.hasAccess('crm', 'view'));

  onMounted(() => {
    if (enabled.value) void crmStore.ensureLoaded();
  });

  const items = computed(() => {
    const staffId = authStore.currentUser?.id;
    if (!enabled.value || !staffId || !isLoaded.value) return [];
    return myReminders(
      staffId,
      {
        stakeholders: stakeholders.value,
        engagements: engagements.value,
        opportunities: opportunities.value,
        settings: crm.value,
      },
      new Date(),
    );
  });

  const count = computed(() => items.value.length);

  return { enabled, items, count };
};
