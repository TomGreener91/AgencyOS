import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useToastStore } from '@/stores/toast.store';
import type { Client, ClientType } from '@/types';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';

export interface NewClientPayload {
  name: string;
  type: ClientType;
  sectorId: string;
  contactEmail: string;
  phone?: string;
  website?: string;
  headquarters?: string;
}

/**
 * Manages CRM client directory state, sector lookups, and client creation.
 */
export const useCrm = () => {
  const authStore = useAuthStore();
  const configStore = useConfigStore();
  const toastStore = useToastStore();

  const { sectors } = storeToRefs(configStore);

  const clients = ref<Client[]>([]);
  const loading = ref(true);
  const processing = ref(false);
  const searchTerm = ref('');

  const canCreateClient = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('crm', 'create_client') ||
      authStore.hasAccess('crm', 'edit'),
  );

  const activeSectors = computed(() =>
    sectors.value.filter((s) => !s.archived).sort((a, b) => a.name.localeCompare(b.name)),
  );

  const sectorLookup = computed(() => new Map(sectors.value.map((s) => [s.id, s])));

  const filteredClients = computed(() => {
    const q = searchTerm.value.trim().toLowerCase();
    if (!q) return clients.value;
    return clients.value.filter(
      (c) => c.name.toLowerCase().includes(q) || c.contactEmail.toLowerCase().includes(q),
    );
  });

  const loadData = async (): Promise<void> => {
    loading.value = true;
    try {
      const [loadedClients] = await Promise.all([
        dataService.getClients(),
        configStore.ensureLoaded(),
      ]);
      clients.value = loadedClients;
    } catch (err: unknown) {
      logger.error('Failed to load client directory:', err);
      toastStore.error('Unable to load client directory.');
    } finally {
      loading.value = false;
    }
  };

  onMounted(() => {
    void loadData();
  });

  /**
   * Validates and persists a new CRM client entity.
   */
  const createClient = async (
    payload: NewClientPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canCreateClient.value) {
      return { ok: false, error: 'You do not have permission to create clients.' };
    }
    if (processing.value) {
      return { ok: false, error: 'Another operation is in progress.' };
    }

    const trimmedName = payload.name.trim();
    const trimmedEmail = payload.contactEmail.trim();
    if (!trimmedName) {
      return { ok: false, error: 'Client name is required.' };
    }
    if (!trimmedEmail) {
      return { ok: false, error: 'Primary contact email is required.' };
    }
    if (!payload.sectorId) {
      return { ok: false, error: 'Please select an industry sector.' };
    }

    processing.value = true;
    try {
      const newClient: Client = {
        id: createEntityId('cl'),
        name: trimmedName,
        type: payload.type,
        sectorId: payload.sectorId,
        contactEmail: trimmedEmail,
        phone: payload.phone?.trim() ?? '',
        website: payload.website?.trim() ?? '',
        headquarters: payload.headquarters?.trim() ?? '',
        status: 'Prospect',
        ownerIds: [],
        contacts: [],
      };
      await dataService.addClient(newClient);
      clients.value = [...clients.value, newClient];
      toastStore.success(`Added "${newClient.name}" to CRM.`);
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to create client:', err);
      return { ok: false, error: 'Unable to create client. Please try again.' };
    } finally {
      processing.value = false;
    }
  };

  return {
    clients,
    activeSectors,
    sectorLookup,
    filteredClients,
    loading,
    processing,
    searchTerm,
    canCreateClient,
    createClient,
  };
};
