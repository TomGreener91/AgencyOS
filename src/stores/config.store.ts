import { defineStore } from 'pinia';
import { ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useToastStore } from '@/stores/toast.store';
import type { Office, Permission, Region, Sector, StaffRole, Team } from '@/types';
import { logger } from '@/utils/logger';

/**
 * Caches shared agency master configuration (teams, locations, sectors, roles, and permissions).
 */
export const useConfigStore = defineStore('config', () => {
  const teams = ref<Team[]>([]);
  const offices = ref<Office[]>([]);
  const regions = ref<Region[]>([]);
  const sectors = ref<Sector[]>([]);
  const roles = ref<StaffRole[]>([]);
  const permissions = ref<Permission[]>([]);
  const isLoaded = ref(false);
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  /**
   * Fetches all agency master configuration collections and refreshes cached state.
   */
  const refresh = async (): Promise<void> => {
    const toastStore = useToastStore();
    isLoading.value = true;
    error.value = null;

    try {
      const [
        loadedTeams,
        loadedOffices,
        loadedRegions,
        loadedSectors,
        loadedRoles,
        loadedPermissions,
      ] = await Promise.all([
        dataService.getTeams(),
        dataService.getOffices(),
        dataService.getRegions(),
        dataService.getSectors(),
        dataService.getRoles('all'),
        dataService.getPermissions(),
      ]);

      teams.value = loadedTeams;
      offices.value = loadedOffices;
      regions.value = loadedRegions;
      sectors.value = loadedSectors;
      roles.value = loadedRoles;
      permissions.value = loadedPermissions;
      isLoaded.value = true;
    } catch (err: unknown) {
      const message = 'Failed to load agency configuration data.';
      error.value = message;
      logger.error(message, err);
      toastStore.error(message);
    } finally {
      isLoading.value = false;
    }
  };

  /**
   * Loads master configuration collections once if not already cached.
   */
  const ensureLoaded = async (): Promise<void> => {
    if (isLoaded.value || isLoading.value) return;
    await refresh();
  };

  return {
    teams,
    offices,
    regions,
    sectors,
    roles,
    permissions,
    isLoaded,
    isLoading,
    error,
    ensureLoaded,
    refresh,
  };
});
