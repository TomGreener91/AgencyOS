import { usingEmulators } from '@/lib/firebase';
import { apiSend } from '@/services/api.service';
import { dataService } from '@/services/data.service';
import type { SeedDataset } from '@/services/types';

/**
 * Loads the fictional sample data into Firestore, wiping it first when asked; `postgres` also reseeds Postgres (emulator only).
 */
export const seedSampleData = async (options: {
  wipe: boolean;
  postgres?: boolean;
}): Promise<void> => {
  const data = await import('@/data/initialData');
  if (options.wipe) await dataService.wipeDatabase();
  const dataset: SeedDataset = {
    SECTORS: data.SECTORS,
    REGIONS: data.REGIONS,
    OFFICES: data.OFFICES,
    TEAMS: data.TEAMS,
    PERMISSIONS: data.PERMISSIONS,
    ROLES: data.ROLES,
    STAFF: data.STAFF,
    ORGANISATIONS: data.ORGANISATIONS,
    TOUCHPOINTS: data.TOUCHPOINTS,
    ACTIONS: data.ACTIONS,
    PROJECTS: data.PROJECTS,
    ALLOCATIONS: data.ALLOCATIONS,
    HARDWARE: data.HARDWARE,
    QUOTES: data.QUOTES,
    LEAVE_REQUESTS: data.LEAVE_REQUESTS,
    QUOTE_TEMPLATES: data.QUOTE_TEMPLATES,
    PROJECT_EXPENSES: data.PROJECT_EXPENSES,
    TIMESHEETS: data.TIMESHEETS,
    STAFF_HISTORY: data.STAFF_HISTORY,
    CONFIG_LISTS: data.CONFIG_LISTS,
    CUSTOM_FIELDS: data.CUSTOM_FIELDS,
    PEOPLE: data.PEOPLE,
  };
  await dataService.seedDatabase(dataset);
  // Postgres is reseeded with the same sample data, only against the local emulator; errors surface to the caller's toast.
  if (options.postgres && usingEmulators) await apiSend('POST', '/dev/seed');
};

/**
 * Seeds a fresh local emulator on the first sign-in, so a new machine needs no manual setup; never touches live data.
 */
export const seedEmptyEmulator = async (): Promise<boolean> => {
  if (!usingEmulators) return false;
  if ((await dataService.getStaff()).length > 0) return false;
  await seedSampleData({ wipe: false });
  return true;
};
