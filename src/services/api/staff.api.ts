import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '@/lib/firebase';
import { apiGet, apiSend } from '@/services/api.service';
import { logger } from '@/utils/logger';
import type { LeaveAllowance, Staff, StaffHistory } from '@/types';
import type {
  CreatedStaff,
  StaffFinancialConfig,
  StaffLeaveAllowanceRecord,
} from '@/services/types';

const address = (id: string): string => `/staff/${encodeURIComponent(id)}`;

/** Lists every staff member, archived included. */
export const getStaff = async (): Promise<Staff[]> =>
  (await apiGet<{ staff: Staff[] }>('/staff')).staff;

/** Lists rate rows for one staff member, or for everyone when `staffId` is 'all'. */
export const getStaffHistory = async (staffId: string): Promise<StaffHistory[]> =>
  (
    await apiGet<{ rates: StaffHistory[] }>('/staff/rates', {
      staffId: staffId === 'all' ? undefined : staffId,
    })
  ).rates;

/** Lists leave allowances for one staff member, or for everyone when no id is given. */
export const getStaffAllowances = async (staffId?: string): Promise<StaffLeaveAllowanceRecord[]> =>
  (await apiGet<{ allowances: StaffLeaveAllowanceRecord[] }>('/staff/allowances', { staffId }))
    .allowances;

/** Creates a staff member with a starting rate and, given a password, their sign-in; returns the stored record and what became of the sign-in. */
export const createStaff = async (
  staff: Staff,
  config: StaffFinancialConfig,
  effectiveDate: string,
  password?: string,
): Promise<CreatedStaff> =>
  apiSend<CreatedStaff>('POST', '/staff', { staff, config, effectiveDate, password });

/** Saves a staff member, recording a rate change from `effectiveDate`, and returns the stored record. */
export const saveStaff = async (
  staff: Staff,
  config: StaffFinancialConfig,
  effectiveDate: string,
): Promise<Staff> =>
  (await apiSend<{ staff: Staff }>('PUT', address(staff.id), { staff, config, effectiveDate }))
    .staff;

/** Creates or replaces one year of a staff member's leave allowance. */
export const saveStaffAllowance = async (
  staffId: string,
  allowance: LeaveAllowance,
): Promise<void> => {
  await apiSend<void>('PUT', `${address(staffId)}/allowances/${allowance.year}`, { allowance });
};

/** Sets a staff member's photo address. */
export const saveStaffAvatar = async (staffId: string, avatarUrl: string): Promise<void> => {
  await apiSend<void>('PUT', `${address(staffId)}/avatar`, { avatarUrl });
};

/** Moves a staff member to a team ('' for none) without touching the rest of their record. */
export const saveStaffTeam = async (staffId: string, teamId: string): Promise<void> => {
  await apiSend<void>('PUT', `${address(staffId)}/team`, { teamId });
};

/** Archives a staff member. */
export const archiveStaff = async (staffId: string): Promise<void> => {
  await apiSend<void>('DELETE', address(staffId));
};

/** Uploads a photo to Firebase Storage and returns its download address; the staff record is not changed. */
export const uploadAvatarFile = async (staffId: string, file: File): Promise<string> => {
  const fileRef = ref(storage, `profile_pictures/${staffId}_${Date.now()}`);
  try {
    await uploadBytes(fileRef, file);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    logger.error(`Storage write failed at ${fileRef.fullPath}:`, error);
    throw new Error(`Unable to complete write operation: ${message}`);
  }
  return getDownloadURL(fileRef);
};
