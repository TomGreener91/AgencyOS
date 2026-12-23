// Staff routes: the staff list, rate history, leave allowances, saving a profile, the photo and archiving.
// Anyone on staff may read; saving needs admin manage_staff. "Delete" archives, as the app always has.
import { getAuth } from 'firebase-admin/auth';
import type { LeaveAllowance, Staff, StaffHistory } from '@/types';
import type { StaffFinancialConfig, StaffSignIn } from '@/services/types';
import { canAccess } from '@/utils/permissions';
import { createStaffSignIn } from '../../auth/staffSignIn';
import type { Db } from '../../db/client';
import { loadAllowances, loadPermissions, loadStaff, loadStaffRates } from '../../db/records/staff';
import {
  archiveStaff,
  bindStaffSignIn,
  createStaff,
  saveAllowance,
  saveAvatar,
  saveStaffTeam,
  updateStaff,
} from '../../db/writes/staff';
import { ApiError, type Access } from '../access';
import { assertStoragePhoto } from '../photoUrl';
import type { Route } from '../router';
import { allowanceBody, avatarBody, staffBody, teamBody } from '../schemas/staff';

const MANAGE_STAFF: Access = [['admin', 'manage_staff']];

type StaffSave = {
  staff: Staff;
  config: StaffFinancialConfig;
  effectiveDate: string;
  password?: string;
};

/** Makes a new staff member's sign-in and links it to their row. The local API has no Firebase Auth. */
const signInFor = async (db: Db, staff: Staff, password: string): Promise<StaffSignIn> => {
  if (process.env.AGENCYOS_LOCAL_API === 'true') {
    return { status: 'failed', message: 'The local API has no Firebase Auth.' };
  }
  const { signIn, uid } = await createStaffSignIn(getAuth(), {
    email: staff.email,
    password,
    fullName: staff.fullName,
  });
  if (uid) await bindStaffSignIn(db, staff.id, uid);
  return signIn;
};

const gone = (): ApiError => new ApiError(404, 'That staff member no longer exists.');

const staffIdOf = (query: unknown): string | undefined => {
  const value = (query as { staffId?: unknown }).staffId;
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/** Whether the caller may manage staff, so a photo can be changed for someone else. */
const managesStaff = async (db: Db, callerId: string): Promise<boolean> => {
  const [caller] = await loadStaff(db, [callerId]);
  return canAccess(caller, await loadPermissions(db), 'admin', 'manage_staff');
};

const saveRoute = (method: 'POST' | 'PUT'): Route<StaffSave> => ({
  method,
  pattern: method === 'POST' ? /^\/staff$/ : /^\/staff\/([\w-]+)$/,
  access: MANAGE_STAFF,
  body: staffBody,
  run: async ({ db, params: [id], body }) => {
    const { staff, config, effectiveDate, password } = body;
    if (id !== undefined && staff.id !== id)
      throw new ApiError(400, 'The record does not match its address.');
    // A profile save sends the stored photo back, so only a new address is checked.
    if (staff.avatarUrl) {
      const [current] = await loadStaff(db, [staff.id]);
      if (staff.avatarUrl !== current?.avatarUrl) assertStoragePhoto(staff.avatarUrl);
    }
    let signIn: StaffSignIn | undefined;
    if (method === 'POST') {
      await db.transaction((tx) => createStaff(tx, staff, config, effectiveDate));
      // After the row is saved, so a refused sign-in still leaves the profile, as the page reports.
      if (password) signIn = await signInFor(db, staff, password);
    } else if (!(await db.transaction((tx) => updateStaff(tx, staff, config, effectiveDate)))) {
      throw gone();
    }
    const [saved] = await loadStaff(db, [staff.id]);
    if (!saved) throw gone();
    return signIn ? { staff: saved, signIn } : { staff: saved };
  },
});

const allowanceRoute: Route<{ allowance: LeaveAllowance }> = {
  method: 'PUT',
  pattern: /^\/staff\/([\w-]+)\/allowances\/(\d+)$/,
  access: [
    ['leave', 'manage_allowances'],
    ['admin', 'manage_staff'],
  ],
  body: allowanceBody,
  run: async ({ db, params: [id = '', year], body }) => {
    if (body.allowance.year !== Number(year))
      throw new ApiError(400, 'The record does not match its address.');
    await saveAllowance(db, id, body.allowance);
    return undefined;
  },
};

const avatarRoute: Route<{ avatarUrl: string }> = {
  method: 'PUT',
  pattern: /^\/staff\/([\w-]+)\/avatar$/,
  access: [
    ['my_data', 'edit_avatar'],
    ['admin', 'manage_staff'],
  ],
  body: avatarBody,
  run: async ({ db, caller, params: [id = ''], body }) => {
    if (caller.staffId !== id && !(await managesStaff(db, caller.staffId)))
      throw new ApiError(403, 'You can only change your own profile photo.');
    assertStoragePhoto(body.avatarUrl);
    if (!(await saveAvatar(db, id, body.avatarUrl))) throw gone();
    return undefined;
  },
};

const teamRoute: Route<{ teamId: string }> = {
  method: 'PUT',
  pattern: /^\/staff\/([\w-]+)\/team$/,
  access: [
    ['admin', 'manage_teams'],
    ['admin', 'manage_staff'],
  ],
  body: teamBody,
  run: async ({ db, params: [id = ''], body }) => {
    if (!(await saveStaffTeam(db, id, body.teamId))) throw gone();
    return undefined;
  },
};

/** The staff module's routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const staffRoutes: Route<any>[] = [
  {
    method: 'GET',
    pattern: /^\/staff$/,
    access: 'staff',
    run: async ({ db }) => ({ staff: await loadStaff(db) }),
  },
  {
    method: 'GET',
    pattern: /^\/staff\/rates$/,
    access: 'staff',
    run: async ({ db, query }): Promise<{ rates: StaffHistory[] }> => ({
      rates: await loadStaffRates(db, staffIdOf(query)),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/staff\/allowances$/,
    access: 'staff',
    run: async ({ db, query }) => ({ allowances: await loadAllowances(db, staffIdOf(query)) }),
  },
  saveRoute('POST'),
  saveRoute('PUT'),
  allowanceRoute,
  avatarRoute,
  teamRoute,
  {
    method: 'DELETE',
    pattern: /^\/staff\/([\w-]+)$/,
    access: MANAGE_STAFF,
    run: async ({ db, params: [id = ''] }) => {
      if (!(await archiveStaff(db, id))) throw gone();
      return undefined;
    },
  },
];
