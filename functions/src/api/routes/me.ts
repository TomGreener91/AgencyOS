// The signed-in staff member's session: who they are, every permission set, their leave allowances and global feature overrides.
import type { FeatureOverrides } from '@/constants/features';
import type { LeaveAllowance, Permission, Staff } from '@/types';
import { loadFeatureOverrides } from '../../db/records/settings';
import { loadAllowances, loadPermissions, loadStaff } from '../../db/records/staff';
import { ApiError } from '../access';
import type { Route } from '../router';

/** What the app needs to start a signed-in session. */
export type Session = {
  staff: Staff;
  permissions: Permission[];
  leaveAllowances: LeaveAllowance[];
  features: FeatureOverrides;
};

/** The session route: open to every staff member, since it is how the app learns what they may do. */
export const meRoutes: Route<undefined>[] = [
  {
    method: 'GET',
    pattern: /^\/me$/,
    access: 'staff',
    run: async ({ db, caller }): Promise<Session> => {
      const [staff] = await loadStaff(db, [caller.staffId]);
      if (!staff)
        throw new ApiError(
          403,
          'Your account is not registered as an authorized agency staff member. Please contact an administrator.',
        );
      const [permissions, allowances, features] = await Promise.all([
        loadPermissions(db),
        loadAllowances(db, caller.staffId),
        loadFeatureOverrides(db),
      ]);
      return {
        staff,
        permissions,
        leaveAllowances: allowances.map(({ staffId: _staffId, ...allowance }) => allowance),
        features,
      };
    },
  },
];
