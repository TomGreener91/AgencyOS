import { describe, expect, it } from 'vitest';
import type { Staff } from '@/types';
import { isAdminStaff, legacyPermissionId } from './permissions';

/** Builds a staff record with only the permission fields the admin check reads. */
function staff(fields: Record<string, unknown>): Staff {
  return { id: 'staff-1', ...fields } as unknown as Staff;
}

describe('isAdminStaff', () => {
  it('is true when permissionIds contains perm_admin', () => {
    expect(isAdminStaff(staff({ permissionIds: ['perm_admin'] }))).toBe(true);
  });

  it('is true for a legacy permissionId of perm_admin', () => {
    expect(isAdminStaff(staff({ permissionId: 'perm_admin' }))).toBe(true);
  });

  it('is false for a non-admin permission', () => {
    expect(isAdminStaff(staff({ permissionIds: ['perm_staff'] }))).toBe(false);
  });

  it('is false for null and undefined', () => {
    expect(isAdminStaff(null)).toBe(false);
    expect(isAdminStaff(undefined)).toBe(false);
  });
});

describe('legacyPermissionId', () => {
  it('returns the legacy string id when present', () => {
    expect(legacyPermissionId(staff({ permissionId: 'perm_staff' }))).toBe('perm_staff');
  });

  it('returns undefined when absent or not a string', () => {
    expect(legacyPermissionId(staff({}))).toBeUndefined();
    expect(legacyPermissionId(staff({ permissionId: 3 }))).toBeUndefined();
  });
});
