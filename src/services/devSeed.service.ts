import { usingEmulators } from '@/lib/firebase';
import { dataService } from '@/services/data.service';
import type { SeedDataset } from '@/services/types';

/**
 * Loads the fictional sample data into the connected database, wiping it first when asked.
 */
export const seedSampleData = async (options: { wipe: boolean }): Promise<void> => {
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
    CLIENTS: data.CLIENTS,
    ENGAGEMENTS: data.ENGAGEMENTS,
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
    STAKEHOLDERS: data.STAKEHOLDERS,
    LEVEL_HISTORY: data.LEVEL_HISTORY,
  };
  await dataService.seedDatabase(dataset);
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
