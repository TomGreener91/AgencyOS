// Delivery routes: resource allocations and timesheets. Several modules read them (the dashboard,
// resourcing, projects and My Data), so reading is open to any signed-in staff member; changing an
// allocation needs the Resourcing action the screens check, including its legacy 'manage' alias.
import { loadAllocation, loadAllocations, loadTimesheets } from '../../db/records/delivery';
import { deleteAllocation, saveAllocation, updateAllocation } from '../../db/writes/delivery';
import { ApiError, type Access } from '../access';
import type { Route } from '../router';
import { allocationBody, allocationsListQuery, type AllocationBody } from '../schemas/delivery';

const WRITE: Access = [
  ['resources', 'manage_allocations'],
  ['resources', 'manage'],
];

/** Keeps each route's body type, so its handler sees the validated body. */
const route = <Body = undefined>(r: Route<Body>): Route<Body> => r;

/** The allocation and timesheet routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const deliveryRoutes: Route<any>[] = [
  route({
    method: 'GET',
    pattern: /^\/allocations$/,
    access: 'staff',
    run: async ({ db, query }) => ({
      allocations: await loadAllocations(db, allocationsListQuery.parse(query)),
    }),
  }),
  route<AllocationBody>({
    method: 'POST',
    pattern: /^\/allocations$/,
    access: WRITE,
    body: allocationBody,
    run: async ({ db, body }) => {
      await db.transaction((tx) => saveAllocation(tx, body.allocation));
      return { allocation: await loadAllocation(db, body.allocation.id) };
    },
  }),
  route<AllocationBody>({
    method: 'PUT',
    pattern: /^\/allocations\/([\w-]+)$/,
    access: WRITE,
    body: allocationBody,
    run: async ({ db, params: [id], body }) => {
      if (id !== body.allocation.id)
        throw new ApiError(400, 'The record does not match its address.');
      if (!(await db.transaction((tx) => updateAllocation(tx, body.allocation))))
        throw new ApiError(404, 'That allocation no longer exists.');
      return { allocation: await loadAllocation(db, body.allocation.id) };
    },
  }),
  route({
    method: 'DELETE',
    pattern: /^\/allocations\/([\w-]+)$/,
    access: WRITE,
    run: async ({ db, params: [id = ''] }) => {
      await db.transaction((tx) => deleteAllocation(tx, id));
      return undefined;
    },
  }),
  route({
    method: 'GET',
    pattern: /^\/timesheets$/,
    access: 'staff',
    run: async ({ db }) => ({ timesheets: await loadTimesheets(db) }),
  }),
];
