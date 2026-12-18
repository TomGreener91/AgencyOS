// Page permission rules shared by the browser (auth.store, the router) and the API's route checks,
// so both sides agree on who may see and change each page.
import type { PageAccess, Permission, PermissionAction, PermissionId, Staff } from '@/types';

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

/** Resolves a staff member's role, merging several assigned roles into one combined grant. */
export const resolveRole = (staff: Staff, roles: readonly Permission[]): Permission | null => {
  const legacyId = legacyPermissionId(staff);
  const assignedIds =
    staff.permissionIds && staff.permissionIds.length > 0
      ? staff.permissionIds
      : legacyId
        ? [legacyId]
        : [];

  if (assignedIds.length === 0) return null;

  const matched = roles.filter((perm) => assignedIds.includes(perm.id));
  if (matched.length === 0) return null;
  if (matched.length === 1) return matched[0];

  const merged: Permission = {
    id: 'merged',
    name: 'Combined Permissions',
    access: {},
  };

  for (const perm of matched) {
    if (!perm.access) continue;
    for (const [pageKey, accessValue] of Object.entries(perm.access)) {
      const pageId = pageKey as PermissionId;
      const access = accessValue as PageAccess | undefined;
      if (!access) continue;

      const existing = merged.access[pageId];
      if (!existing) {
        merged.access[pageId] = {
          enabled: access.enabled,
          actions: { ...access.actions },
        };
      } else {
        existing.enabled = existing.enabled || access.enabled;
        for (const [actionKey, allowed] of Object.entries(access.actions ?? {})) {
          if (allowed) {
            existing.actions[actionKey] = true;
          }
        }
      }
    }
  }

  return merged;
};

/** Decides whether a staff member may view a page, or take an action on it, under their roles. */
export const canAccess = (
  staff: Staff | null | undefined,
  roles: readonly Permission[],
  pageId: PermissionId,
  action: PermissionAction = 'view',
): boolean => {
  if (!staff) return false;
  if (isAdminStaff(staff)) return true;
  if (pageId === 'my_data' && action === 'view') return true;

  const role = resolveRole(staff, roles);
  if (!role || !role.access) return false;

  const pageAccess = role.access[pageId];
  if (pageId === 'my_data') return Boolean(pageAccess?.actions?.[action]);
  if (!pageAccess || !pageAccess.enabled) return false;
  if (action === 'view') return true;
  return Boolean(pageAccess.actions?.[action]);
};
