import { describe, expect, it } from 'vitest';
import type { Permission, Staff } from '@/types';
import { canAccess, isAdminStaff, legacyPermissionId, resolveRole } from './permissions';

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

const viewer: Permission = {
  id: 'perm_viewer',
  name: 'Viewer',
  access: {
    crm: { enabled: true, actions: { view: true } },
    projects: { enabled: false, actions: {} },
  },
};
const editor: Permission = {
  id: 'perm_editor',
  name: 'Editor',
  access: {
    crm: { enabled: false, actions: { log_activity: true, create_organisation: true } },
    my_data: { enabled: false, actions: { edit_avatar: true } },
  },
};
const roles = [viewer, editor];

describe('canAccess', () => {
  it('always passes an admin', () => {
    expect(canAccess(staff({ permissionIds: ['perm_admin'] }), [], 'admin', 'manage_config')).toBe(
      true,
    );
  });

  it('always allows my_data view for any signed-in staff member regardless of role', () => {
    const none = staff({});
    expect(canAccess(none, roles, 'my_data')).toBe(true);
    expect(canAccess(none, roles, 'my_data', 'edit_avatar')).toBe(false);
    expect(canAccess(none, roles, 'crm')).toBe(false);

    const crmOnly = staff({ permissionIds: ['perm_viewer'] });
    expect(canAccess(crmOnly, roles, 'my_data')).toBe(true);
    expect(canAccess(crmOnly, roles, 'my_data', 'edit_avatar')).toBe(false);

    const avatarEditor = staff({ permissionIds: ['perm_editor'] });
    expect(canAccess(avatarEditor, roles, 'my_data', 'edit_avatar')).toBe(true);
  });

  it('fails a disabled or missing page', () => {
    const s = staff({ permissionIds: ['perm_viewer'] });
    expect(canAccess(s, roles, 'projects')).toBe(false);
    expect(canAccess(s, roles, 'hardware')).toBe(false);
  });

  it('requires the action flag for non-view actions', () => {
    const s = staff({ permissionIds: ['perm_viewer'] });
    expect(canAccess(s, roles, 'crm')).toBe(true);
    expect(canAccess(s, roles, 'crm', 'log_activity')).toBe(false);
  });

  it('merges several roles: enabled and action flags combine', () => {
    const s = staff({ permissionIds: ['perm_viewer', 'perm_editor'] });
    expect(resolveRole(s, roles)?.id).toBe('merged');
    expect(canAccess(s, roles, 'crm', 'log_activity')).toBe(true);
    expect(canAccess(s, roles, 'crm', 'create_organisation')).toBe(true);
  });

  it('uses the legacy permissionId and rejects null staff', () => {
    expect(resolveRole(staff({ permissionId: 'perm_viewer' }), roles)).toBe(viewer);
    expect(canAccess(null, roles, 'my_data')).toBe(false);
  });
});
