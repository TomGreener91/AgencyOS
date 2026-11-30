import type { Staff } from '@/types';

/** Reads the legacy single `permissionId` string that older staff records still carry. */
export const legacyPermissionId = (staff: Staff): string | undefined => {
  if ('permissionId' in staff && typeof staff.permissionId === 'string') {
    return staff.permissionId;
  }
  return undefined;
};

/** Shared admin rule so the browser and server Functions agree on who is an admin. */
export const isAdminStaff = (staff: Staff | null | undefined): boolean => {
  if (!staff) return false;
  return Boolean(
    staff.permissionIds?.includes('perm_admin') || legacyPermissionId(staff) === 'perm_admin',
  );
};
