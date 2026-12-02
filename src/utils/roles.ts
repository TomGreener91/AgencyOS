import type { StaffRole } from '@/types';

/** Keeps the latest non-archived rate card per role name and band that is in force on `date`. */
export const rolesInForceOn = (roles: StaffRole[], date: string): StaffRole[] => {
  const targetDate = date.slice(0, 10);
  const activeEffective = roles
    .filter((role) => !role.archived && role.effectiveDate.slice(0, 10) <= targetDate)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  const latestByRoleAndBand = new Map<string, StaffRole>();
  for (const role of activeEffective) {
    latestByRoleAndBand.set(`${role.roleName}::${role.band}`, role);
  }
  return Array.from(latestByRoleAndBand.values());
};
