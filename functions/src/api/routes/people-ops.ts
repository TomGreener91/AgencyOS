// Leave and hardware routes. Reading leave or hardware for a named staff member is also open to that
// member through My Data; everything else needs the module's own actions.
import { canAccess } from '@/utils/permissions';
import type { Db } from '../../db/client';
import {
  loadHardware,
  loadHardwareItem,
  loadLeaveRequest,
  loadLeaveRequests,
} from '../../db/records/people-ops';
import { loadPermissions, loadStaff } from '../../db/records/staff';
import {
  archiveHardware,
  createHardware,
  createLeaveRequest,
  deleteLeaveRequest,
  updateHardware,
  updateLeaveRequest,
} from '../../db/writes/people-ops';
import { ApiError, type Access } from '../access';
import type { Route } from '../router';
import { hardwareBody, leaveBody } from '../schemas/people-ops';

type Pair = Exclude<Access, 'staff'>[number];

const LEAVE_READ: Pair[] = [
  'view',
  'view_own',
  'request_own',
  'edit_own',
  'view_reports',
  'approve_reports',
  'view_department',
  'view_everyone',
  'approve_everyone',
  'manage_allowances',
].map((action): Pair => ['leave', action]);

const LEAVE_WRITE: Pair[] = [
  ['leave', 'request_own'],
  ['leave', 'edit_own'],
  ['leave', 'approve_reports'],
  ['leave', 'approve_everyone'],
];

const HARDWARE_READ: Pair[] = [['hardware', 'view']];

const HARDWARE_WRITE: Pair[] = [
  ['hardware', 'manage_inventory'],
  ['hardware', 'allocate'],
  ['hardware', 'checkout'],
  ['hardware', 'checkin'],
];

const staffIdOf = (query: unknown): string | undefined => {
  const value = (query as { staffId?: unknown }).staffId;
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/** Whether the caller holds any one of the pairs; used where a route is also open to My Data for the caller's own records. */
const holdsAny = async (db: Db, callerId: string, pairs: Pair[]): Promise<boolean> => {
  const [caller] = await loadStaff(db, [callerId]);
  const permissions = await loadPermissions(db);
  return pairs.some(([page, action]) => canAccess(caller, permissions, page, action));
};

const missing = (what: string): ApiError => new ApiError(404, `That ${what} no longer exists.`);

/** Keeps each route's body type, so its handler sees the validated body. */
const route = <Body = undefined>(r: Route<Body>): Route<Body> => r;

/** The leave and hardware routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const peopleOpsRoutes: Route<any>[] = [
  route({
    method: 'GET',
    pattern: /^\/leave\/requests$/,
    access: [...LEAVE_READ, ['my_data', 'view']],
    run: async ({ db, caller, query }) => {
      const staffId = staffIdOf(query);
      if (staffId !== caller.staffId && !(await holdsAny(db, caller.staffId, LEAVE_READ)))
        throw new ApiError(403, 'You can only see your own leave.');
      return { requests: await loadLeaveRequests(db, staffId) };
    },
  }),
  route({
    method: 'POST',
    pattern: /^\/leave\/requests$/,
    access: LEAVE_WRITE,
    body: leaveBody,
    run: async ({ db, body }) => {
      await createLeaveRequest(db, body.request);
      const request = await loadLeaveRequest(db, body.request.id);
      if (!request) throw missing('leave request');
      return { request };
    },
  }),
  route({
    method: 'PUT',
    pattern: /^\/leave\/requests\/([\w-]+)$/,
    access: LEAVE_WRITE,
    body: leaveBody,
    run: async ({ db, params: [id], body }) => {
      if (body.request.id !== id) throw new ApiError(400, 'The record does not match its address.');
      if (!(await updateLeaveRequest(db, body.request))) throw missing('leave request');
      const request = await loadLeaveRequest(db, body.request.id);
      if (!request) throw missing('leave request');
      return { request };
    },
  }),
  route({
    method: 'DELETE',
    pattern: /^\/leave\/requests\/([\w-]+)$/,
    access: LEAVE_WRITE,
    run: async ({ db, params: [id = ''] }) => {
      await deleteLeaveRequest(db, id);
      return undefined;
    },
  }),
  route({
    method: 'GET',
    pattern: /^\/hardware$/,
    access: [...HARDWARE_READ, ['my_data', 'view']],
    run: async ({ db, caller, query }) => {
      const staffId = staffIdOf(query);
      if (staffId !== caller.staffId && !(await holdsAny(db, caller.staffId, HARDWARE_READ)))
        throw new ApiError(403, 'You can only see your own hardware.');
      return { hardware: await loadHardware(db, staffId) };
    },
  }),
  route({
    method: 'POST',
    pattern: /^\/hardware$/,
    access: HARDWARE_WRITE,
    body: hardwareBody,
    run: async ({ db, body }) => {
      await createHardware(db, body.item);
      const item = await loadHardwareItem(db, body.item.id);
      if (!item) throw missing('hardware item');
      return { item };
    },
  }),
  route({
    method: 'PUT',
    pattern: /^\/hardware\/([\w-]+)$/,
    access: HARDWARE_WRITE,
    body: hardwareBody,
    run: async ({ db, params: [id], body }) => {
      if (body.item.id !== id) throw new ApiError(400, 'The record does not match its address.');
      if (!(await updateHardware(db, body.item))) throw missing('hardware item');
      const item = await loadHardwareItem(db, body.item.id);
      if (!item) throw missing('hardware item');
      return { item };
    },
  }),
  route({
    method: 'DELETE',
    pattern: /^\/hardware\/([\w-]+)$/,
    access: HARDWARE_WRITE,
    run: async ({ db, params: [id = ''] }) => {
      if (!(await archiveHardware(db, id))) throw missing('hardware item');
      return undefined;
    },
  }),
];
