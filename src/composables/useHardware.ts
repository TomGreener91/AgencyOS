import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useStaffStore } from '@/stores/staff.store';
import { useToastStore } from '@/stores/toast.store';
import type { HardwareCondition, HardwareItem, HardwareType } from '@/types';
import { formatDateKey } from '@/utils/date';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';

export interface HardwareFormPayload {
  name: string;
  serialNumber: string;
  type: HardwareType;
  condition: HardwareCondition;
  officeId: string;
  purchaseDate: string;
  assignedUserId: string;
}

/**
 * Manages hardware inventory state, RBAC checks, and asset custody workflows.
 */
export const useHardware = () => {
  const authStore = useAuthStore();
  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { currentUser } = storeToRefs(authStore);
  const { offices } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);

  const hardware = ref<HardwareItem[]>([]);
  const loading = ref(true);
  const processing = ref(false);

  const searchTerm = ref('');
  const filterOffice = ref('All');
  const filterType = ref('All');
  const showArchived = ref(false);

  const canManage = computed(() => authStore.hasAccess('hardware', 'manage_inventory'));
  const canAllocate = computed(() => authStore.hasAccess('hardware', 'allocate'));
  const canCheckout = computed(
    () => canManage.value || canAllocate.value || authStore.hasAccess('hardware', 'checkout'),
  );
  const canCheckin = computed(
    () => canManage.value || canAllocate.value || authStore.hasAccess('hardware', 'checkin'),
  );
  const canOverrideAssignee = computed(() => canManage.value || canAllocate.value);

  /**
   * Determines whether the active user may check in the given hardware item.
   */
  const canUserCheckIn = (item: HardwareItem): boolean => {
    if (item.archived || !item.assignedUserId) return false;
    const isMyItem = item.assignedUserId === currentUser.value?.id;
    return (isMyItem && canCheckin.value) || canManage.value;
  };

  /**
   * Determines whether the active user may check out the given hardware item.
   */
  const canUserCheckOut = (item: HardwareItem): boolean => {
    return !item.archived && !item.assignedUserId && canCheckout.value;
  };

  const loadData = async (): Promise<void> => {
    loading.value = true;
    try {
      const [items] = await Promise.all([
        dataService.getHardware(),
        configStore.ensureLoaded(),
        staffStore.loadStaffDirectory(false),
      ]);
      hardware.value = items;
    } catch (err: unknown) {
      logger.error('Failed to load hardware inventory:', err);
      toastStore.error('Unable to load hardware inventory.');
    } finally {
      loading.value = false;
    }
  };

  onMounted(() => {
    void loadData();
  });

  const stats = computed(() => {
    const activeItems = hardware.value.filter((h) => !h.archived);
    const total = activeItems.length;
    const checkedOut = activeItems.filter((h) => Boolean(h.assignedUserId)).length;
    return {
      total,
      checkedOut,
      available: total - checkedOut,
    };
  });

  const filteredHardware = computed(() => {
    const queryText = searchTerm.value.trim().toLowerCase();
    return hardware.value.filter((item) => {
      if (!showArchived.value && item.archived) return false;
      const matchesSearch =
        !queryText ||
        item.name.toLowerCase().includes(queryText) ||
        item.serialNumber.toLowerCase().includes(queryText);
      const matchesOffice = filterOffice.value === 'All' || item.officeId === filterOffice.value;
      const matchesType = filterType.value === 'All' || item.type === filterType.value;
      return matchesSearch && matchesOffice && matchesType;
    });
  });

  const officeLookup = computed(() => new Map(offices.value.map((o) => [o.id, o])));
  const staffLookup = computed(() => new Map(staffList.value.map((s) => [s.id, s])));

  const upsertLocalItem = (saved: HardwareItem): void => {
    const idx = hardware.value.findIndex((item) => item.id === saved.id);
    if (idx >= 0) {
      hardware.value = hardware.value.map((item) => (item.id === saved.id ? saved : item));
    } else {
      hardware.value = [...hardware.value, saved];
    }
  };

  /**
   * Validates and saves a new or edited hardware item, preserving archive state on edit and handling duplicate serial checks.
   */
  const saveHardware = async (
    payload: HardwareFormPayload,
    editingItem: HardwareItem | null,
    confirmRestoreArchived = false,
  ): Promise<{ ok: boolean; error?: string; archivedMatch?: HardwareItem }> => {
    if (!canManage.value) {
      return { ok: false, error: 'You do not have permission to manage hardware inventory.' };
    }
    if (processing.value) {
      return { ok: false, error: 'Another operation is already in progress.' };
    }

    const trimmedName = payload.name.trim();
    const normalizedSerial = payload.serialNumber.trim() || 'N/A';

    if (!trimmedName) {
      return { ok: false, error: 'Asset name is required.' };
    }
    if (!payload.officeId) {
      return { ok: false, error: 'Home office is required.' };
    }

    if (normalizedSerial.toLowerCase() !== 'n/a') {
      const activeDuplicate = hardware.value.find(
        (h) =>
          !h.archived &&
          h.id !== editingItem?.id &&
          h.serialNumber.trim().toLowerCase() === normalizedSerial.toLowerCase(),
      );
      if (activeDuplicate) {
        return {
          ok: false,
          error: `An active asset with serial number "${normalizedSerial}" already exists.`,
        };
      }

      if (!editingItem) {
        const archivedDuplicate = hardware.value.find(
          (h) =>
            h.archived && h.serialNumber.trim().toLowerCase() === normalizedSerial.toLowerCase(),
        );
        if (archivedDuplicate && !confirmRestoreArchived) {
          return { ok: false, archivedMatch: archivedDuplicate };
        }
        if (archivedDuplicate && confirmRestoreArchived) {
          processing.value = true;
          try {
            const restored: HardwareItem = {
              ...archivedDuplicate,
              name: trimmedName,
              serialNumber: normalizedSerial,
              type: payload.type,
              officeId: payload.officeId,
              condition: payload.condition,
              purchaseDate: payload.purchaseDate || formatDateKey(new Date()),
              assignedUserId: payload.assignedUserId || undefined,
              archived: false,
            };
            await dataService.updateHardware(restored);
            upsertLocalItem(restored);
            toastStore.success(`Restored archived asset "${restored.name}".`);
            return { ok: true };
          } catch (err: unknown) {
            logger.error('Failed to restore archived hardware:', err);
            return { ok: false, error: 'Failed to restore archived hardware.' };
          } finally {
            processing.value = false;
          }
        }
      }
    }

    processing.value = true;
    try {
      const commonFields = {
        name: trimmedName,
        serialNumber: normalizedSerial,
        type: payload.type,
        officeId: payload.officeId,
        condition: payload.condition,
        purchaseDate: payload.purchaseDate || formatDateKey(new Date()),
        assignedUserId: payload.assignedUserId || undefined,
      };

      if (editingItem) {
        const updated: HardwareItem = {
          ...editingItem,
          ...commonFields,
          archived: editingItem.archived,
        };
        await dataService.updateHardware(updated);
        upsertLocalItem(updated);
        toastStore.success(`Updated "${updated.name}".`);
      } else {
        const created: HardwareItem = {
          id: createEntityId('hw'),
          ...commonFields,
          archived: false,
        };
        await dataService.addHardware(created);
        upsertLocalItem(created);
        toastStore.success(`Added "${created.name}".`);
      }

      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to save hardware item:', err);
      return { ok: false, error: 'Unable to save hardware item. Please try again.' };
    } finally {
      processing.value = false;
    }
  };

  /**
   * Checks out an available, non-archived hardware asset to the active staff member.
   */
  const confirmCheckOut = async (item: HardwareItem): Promise<boolean> => {
    const user = currentUser.value;
    if (!user || !canUserCheckOut(item)) {
      toastStore.error('You are not authorized to check out this asset.');
      return false;
    }
    if (processing.value) return false;

    processing.value = true;
    try {
      const latestHardware = await dataService.getHardware();
      const serverItem = latestHardware.find((h) => h.id === item.id);
      if (!serverItem || serverItem.archived || serverItem.assignedUserId) {
        hardware.value = latestHardware;
        toastStore.warning('This asset is no longer available for checkout.');
        return false;
      }

      const updated: HardwareItem = { ...serverItem, assignedUserId: user.id };
      await dataService.updateHardware(updated);
      upsertLocalItem(updated);
      toastStore.success(`Checked out "${updated.name}".`);
      return true;
    } catch (err: unknown) {
      logger.error('Failed to check out hardware:', err);
      toastStore.error('Unable to check out hardware item.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  /**
   * Checks a hardware asset back in and assigns its updated office location.
   */
  const confirmCheckIn = async (item: HardwareItem, returnOfficeId: string): Promise<boolean> => {
    if (!canUserCheckIn(item)) {
      toastStore.error('You are not authorized to check in this asset.');
      return false;
    }
    if (!returnOfficeId) {
      toastStore.error('Please select a return office.');
      return false;
    }
    if (processing.value) return false;

    processing.value = true;
    try {
      const updated: HardwareItem = {
        ...item,
        assignedUserId: undefined,
        officeId: returnOfficeId,
      };
      await dataService.updateHardware(updated);
      upsertLocalItem(updated);
      toastStore.success(`Returned "${updated.name}" to inventory.`);
      return true;
    } catch (err: unknown) {
      logger.error('Failed to check in hardware:', err);
      toastStore.error('Unable to return hardware item.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  /**
   * Archives or restores a hardware item when authorized.
   */
  const toggleArchiveHardware = async (item: HardwareItem): Promise<boolean> => {
    if (!canManage.value) {
      toastStore.error('You do not have permission to archive or restore hardware.');
      return false;
    }
    if (processing.value) return false;

    processing.value = true;
    try {
      if (!item.archived) {
        await dataService.deleteHardware(item.id);
        upsertLocalItem({ ...item, archived: true });
        toastStore.success(`Archived "${item.name}".`);
      } else {
        const restored: HardwareItem = { ...item, archived: false };
        await dataService.updateHardware(restored);
        upsertLocalItem(restored);
        toastStore.success(`Restored "${item.name}".`);
      }
      return true;
    } catch (err: unknown) {
      logger.error('Failed to update hardware archive state:', err);
      toastStore.error('Unable to update hardware archive state.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  return {
    currentUser,
    hardware,
    offices,
    staffList,
    officeLookup,
    staffLookup,
    loading,
    processing,
    searchTerm,
    filterOffice,
    filterType,
    showArchived,
    stats,
    filteredHardware,
    canManage,
    canOverrideAssignee,
    canUserCheckIn,
    canUserCheckOut,
    saveHardware,
    confirmCheckOut,
    confirmCheckIn,
    toggleArchiveHardware,
  };
};
