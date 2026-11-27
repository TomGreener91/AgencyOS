import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useStaffStore } from '@/stores/staff.store';
import { useToastStore } from '@/stores/toast.store';
import type { Client, Engagement, EngagementType } from '@/types';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';

export interface NewEngagementPayload {
  clientId: string;
  date: string;
  type: EngagementType;
  subject: string;
  externalAttendeesText: string;
  internalAttendeeIds: string[];
  notes: string;
  actionItems: string;
}

const sortEngagementsDesc = (list: Engagement[]): Engagement[] =>
  [...list].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

/**
 * Manages agency-wide client engagement history, filtering, and logging.
 */
export const useEngagements = () => {
  const authStore = useAuthStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { staffList } = storeToRefs(staffStore);

  const engagements = ref<Engagement[]>([]);
  const clients = ref<Client[]>([]);
  const loading = ref(true);
  const processing = ref(false);
  const searchTerm = ref('');

  const canAddEngagement = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('engagements', 'create') ||
      authStore.hasAccess('engagements', 'modify'),
  );

  const clientLookup = computed(() => new Map(clients.value.map((c) => [c.id, c])));
  const staffLookup = computed(() => new Map(staffList.value.map((s) => [s.id, s])));

  const activeStaff = computed(() =>
    staffList.value.filter((s) => !s.archived).sort((a, b) => a.fullName.localeCompare(b.fullName)),
  );

  const filteredEngagements = computed(() => {
    const q = searchTerm.value.trim().toLowerCase();
    if (!q) return engagements.value;
    return engagements.value.filter((eng) => {
      const clientName = clientLookup.value.get(eng.clientId)?.name ?? '';
      return (
        eng.subject.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q) ||
        (eng.type ?? '').toLowerCase().includes(q)
      );
    });
  });

  const loadData = async (): Promise<void> => {
    loading.value = true;
    try {
      const [loadedEngagements, loadedClients] = await Promise.all([
        dataService.getAllEngagements(),
        dataService.getClients(),
        staffStore.loadStaffDirectory(false),
      ]);
      engagements.value = sortEngagementsDesc(loadedEngagements);
      clients.value = loadedClients;
    } catch (err: unknown) {
      logger.error('Failed to load engagements:', err);
      toastStore.error('Unable to load engagements.');
    } finally {
      loading.value = false;
    }
  };

  onMounted(() => {
    void loadData();
  });

  /**
   * Validates and persists a new engagement, keeping the history sorted newest-first.
   */
  const logEngagement = async (
    payload: NewEngagementPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canAddEngagement.value) {
      return { ok: false, error: 'You do not have permission to log engagements.' };
    }
    if (processing.value) {
      return { ok: false, error: 'Another operation is in progress.' };
    }
    if (!payload.clientId) {
      return { ok: false, error: 'Please select a client before submitting.' };
    }
    if (!payload.date) {
      return { ok: false, error: 'Engagement date is required.' };
    }
    if (!payload.subject.trim() || !payload.notes.trim()) {
      return { ok: false, error: 'Subject and notes are required.' };
    }

    processing.value = true;
    try {
      const externalAttendeeNames = Array.from(
        new Set(
          payload.externalAttendeesText
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean),
        ),
      );

      const newEngagement: Engagement = {
        id: createEntityId('eng'),
        clientId: payload.clientId,
        date: payload.date,
        type: payload.type,
        subject: payload.subject.trim(),
        notes: payload.notes.trim(),
        internalAttendeeIds: payload.internalAttendeeIds,
        externalAttendeeNames,
        actionItems: payload.actionItems.trim() || undefined,
      };

      await dataService.addEngagement(newEngagement);
      engagements.value = sortEngagementsDesc([...engagements.value, newEngagement]);
      toastStore.success('Engagement logged.');
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to log engagement:', err);
      return { ok: false, error: 'Unable to log engagement. Please try again.' };
    } finally {
      processing.value = false;
    }
  };

  return {
    clients,
    activeStaff,
    clientLookup,
    staffLookup,
    filteredEngagements,
    loading,
    processing,
    searchTerm,
    canAddEngagement,
    logEngagement,
  };
};
