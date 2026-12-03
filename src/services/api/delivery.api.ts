import { apiGet, apiSend } from '@/services/api.service';
import type { Allocation, Timesheet } from '@/types';

const address = (id: string): string => `/allocations/${encodeURIComponent(id)}`;

const listAllocations = async (filter?: Record<string, string>): Promise<Allocation[]> =>
  (await apiGet<{ allocations: Allocation[] }>('/allocations', filter)).allocations;

/** Lists all resource allocations across projects and staff. */
export const getAllocations = (): Promise<Allocation[]> => listAllocations();

/** Lists the allocations booked on one project. */
export const getAllocationsByProject = (projectId: string): Promise<Allocation[]> =>
  listAllocations({ projectId });

/** Lists the allocations booked for one staff member. */
export const getAllocationsByStaff = (staffId: string): Promise<Allocation[]> =>
  listAllocations({ staffId });

/** Saves a new allocation block and returns the stored one. */
export const addAllocation = async (alloc: Allocation): Promise<Allocation> =>
  (await apiSend<{ allocation: Allocation }>('POST', '/allocations', { allocation: alloc }))
    .allocation;

/** Saves changes to an existing allocation block and returns the stored one. */
export const updateAllocation = async (alloc: Allocation): Promise<Allocation> =>
  (
    await apiSend<{ allocation: Allocation }>('PUT', address(alloc.id), {
      allocation: alloc,
    })
  ).allocation;

/** Deletes an allocation block. */
export const deleteAllocation = async (id: string): Promise<void> => {
  await apiSend<void>('DELETE', address(id));
};

/** Lists all timesheet entries. */
export const getTimesheets = async (): Promise<Timesheet[]> =>
  (await apiGet<{ timesheets: Timesheet[] }>('/timesheets')).timesheets;
