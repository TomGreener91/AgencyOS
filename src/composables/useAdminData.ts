import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import type { StaffFinancialConfig } from '@/services/types';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useFeaturesStore } from '@/stores/features.store';
import { useStaffStore } from '@/stores/staff.store';
import { useToastStore } from '@/stores/toast.store';
import { getStaffHistoryForDate } from '@/utils/capacity';
import { formatDateKey } from '@/utils/date';
import { logger } from '@/utils/logger';

export type AdminTabId =
  'teams' | 'staff' | 'locations' | 'roles' | 'sectors' | 'permissions' | 'lists' | 'features';

/**
 * Coordinates batched admin dataset loading, granular admin RBAC flags, and financial config lookup.
 */
export const useAdminData = () => {
  const authStore = useAuthStore();
  const configStore = useConfigStore();
  const featuresStore = useFeaturesStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { staffHistory } = storeToRefs(staffStore);

  const loading = ref(true);
  const showArchived = ref(false);
  const activeTab = ref<AdminTabId>('teams');

  const canManageTeams = computed(() => authStore.hasAccess('admin', 'manage_teams'));
  const canManageStaff = computed(() => authStore.hasAccess('admin', 'manage_staff'));
  const canManageLocations = computed(() => authStore.hasAccess('admin', 'manage_locations'));
  const canManageRoles = computed(() => authStore.hasAccess('admin', 'manage_roles'));
  const canManageSectors = computed(() => authStore.hasAccess('admin', 'manage_sectors'));
  const canManagePermissions = computed(() => authStore.hasAccess('admin', 'manage_permissions'));
  const canManageConfig = computed(() => authStore.hasAccess('admin', 'manage_config'));

  /**
   * Loads all agency configuration collections and staff records + history in parallel without N+1 queries.
   */
  const refreshData = async (): Promise<void> => {
    try {
      await Promise.all([
        configStore.refresh(),
        staffStore.loadStaffDirectory(true),
        featuresStore.refresh(),
      ]);
    } catch (err: unknown) {
      logger.error('Failed to load admin configuration:', err);
      toastStore.error('Unable to load administration data.');
    } finally {
      loading.value = false;
    }
  };

  onMounted(() => {
    loading.value = true;
    void refreshData();
  });

  /**
   * Returns the latest effective financial & capacity configuration for a staff member as of today.
   */
  const getLatestConfig = (staffId: string): StaffFinancialConfig => {
    const todayKey = formatDateKey(new Date());
    const effective = getStaffHistoryForDate(staffId, todayKey, staffHistory.value);
    return {
      hourlyRate: effective?.hourlyRate ?? 0,
      weeklyCapacity: effective?.weeklyCapacity ?? 40,
      targetUtilization: effective?.targetUtilization ?? 0.8,
    };
  };

  return {
    loading,
    showArchived,
    activeTab,
    canManageTeams,
    canManageStaff,
    canManageLocations,
    canManageRoles,
    canManageSectors,
    canManagePermissions,
    canManageConfig,
    refreshData,
    getLatestConfig,
  };
};
