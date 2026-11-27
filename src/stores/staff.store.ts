import { defineStore } from 'pinia';
import { ref } from 'vue';
import { dataService } from '@/services/data.service';
import type { StaffLeaveAllowanceRecord } from '@/services/types';
import { useToastStore } from '@/stores/toast.store';
import type { Staff, StaffHistory } from '@/types';
import { logger } from '@/utils/logger';

/**
 * Caches agency staff directory, leave allowances, and optional financial/capacity history.
 */
export const useStaffStore = defineStore('staff', () => {
  const staffList = ref<Staff[]>([]);
  const staffHistory = ref<StaffHistory[]>([]);
  const leaveAllowances = ref<StaffLeaveAllowanceRecord[]>([]);
  const isLoading = ref(false);
  const hasHistoryLoaded = ref(false);
  const error = ref<string | null>(null);

  /**
   * Loads staff profiles, leave allowances, and optionally staff financial history in parallel.
   */
  const loadStaffDirectory = async (includeHistory = false): Promise<void> => {
    const toastStore = useToastStore();
    isLoading.value = true;
    error.value = null;

    try {
      const [staff, allowances, history] = await Promise.all([
        dataService.getStaff(),
        dataService.getStaffAllowances().catch((allowanceErr: unknown) => {
          logger.warn('Failed to load staff leave allowances:', allowanceErr);
          return [] as StaffLeaveAllowanceRecord[];
        }),
        includeHistory
          ? dataService.getStaffHistory('all').catch((historyErr: unknown) => {
              logger.warn('Failed to load staff history:', historyErr);
              return [] as StaffHistory[];
            })
          : Promise.resolve<StaffHistory[]>([]),
      ]);

      leaveAllowances.value = allowances;
      staffList.value = staff.map((member) => ({
        ...member,
        leaveAllowances: allowances.filter((a) => a.staffId === member.id),
      }));

      if (includeHistory) {
        staffHistory.value = history;
        hasHistoryLoaded.value = true;
      }
    } catch (err: unknown) {
      const message = 'Failed to load staff directory.';
      error.value = message;
      logger.error(message, err);
      toastStore.error(message);
    } finally {
      isLoading.value = false;
    }
  };

  /**
   * Forces a refresh of cached staff directory data and optionally financial history.
   */
  const refresh = async (includeHistory = hasHistoryLoaded.value): Promise<void> => {
    await loadStaffDirectory(includeHistory);
  };

  return {
    staffList,
    staffHistory,
    leaveAllowances,
    isLoading,
    hasHistoryLoaded,
    error,
    loadStaffDirectory,
    refresh,
  };
});
