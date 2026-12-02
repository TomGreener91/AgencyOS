// Reads staff, permission sets and leave allowances as the app's own records. A staff record carries
// its permission ids but never leave stats or requests, which the leave screens load themselves.
import { asc, eq, inArray } from 'drizzle-orm';
import type { Permission, Staff, StaffHistory } from '@/types';
import type { StaffLeaveAllowanceRecord } from '@/services/types';
import type { Db } from '../client';
import * as t from '../schema';
import { optional } from './crm';

const toStaff = (row: typeof t.staff.$inferSelect, permissionIds: string[]): Staff => ({
  id: row.id,
  fullName: row.fullName,
  email: row.email,
  teamId: row.teamId ?? '',
  officeId: row.officeId ?? '',
  jobTitle: row.jobTitle ?? '',
  workingDays: row.workingDays,
  startDate: row.startDate ?? '',
  permissionIds,
  ...optional('authUid', row.authUid),
  ...optional('lineManagerId', row.lineManagerId),
  ...optional('avatarUrl', row.avatarUrl),
  ...optional('endDate', row.endDate),
  ...(row.archived ? { archived: true } : {}),
});

/** Lists staff (only `ids` when given) in id order, each with the ids of their permission sets. */
export async function loadStaff(db: Db, ids?: string[]): Promise<Staff[]> {
  if (ids?.length === 0) return [];
  const rows = await db
    .select()
    .from(t.staff)
    .where(ids ? inArray(t.staff.id, ids) : undefined)
    .orderBy(asc(t.staff.id));
  const links = await db
    .select()
    .from(t.staffPermission)
    .where(ids ? inArray(t.staffPermission.staffId, ids) : undefined)
    .orderBy(asc(t.staffPermission.permissionId));
  return rows.map((row) =>
    toStaff(
      row,
      links.filter((l) => l.staffId === row.id).map((l) => l.permissionId),
    ),
  );
}

/** Lists every permission set, archived included, in id order. */
export async function loadPermissions(db: Db): Promise<Permission[]> {
  const rows = await db.select().from(t.permission).orderBy(asc(t.permission.id));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    access: row.access as Permission['access'],
    ...(row.archived ? { archived: true } : {}),
  }));
}

/** The allowance read, kept apart so a test can prove it uses an index. */
export const allowancesQuery = (db: Db, staffId?: string) =>
  db
    .select()
    .from(t.leaveAllowance)
    .where(staffId ? eq(t.leaveAllowance.staffId, staffId) : undefined)
    .orderBy(asc(t.leaveAllowance.staffId), asc(t.leaveAllowance.year));

/** Lists leave allowances for one staff member, or for everyone, ordered by staff then year. */
export async function loadAllowances(
  db: Db,
  staffId?: string,
): Promise<StaffLeaveAllowanceRecord[]> {
  const rows = await allowancesQuery(db, staffId);
  return rows.map((r) => ({
    staffId: r.staffId,
    year: r.year,
    base: r.base,
    brought: r.brought,
    sold: r.sold,
    carryOver: r.carryOver,
  }));
}

/** The rate read, kept apart so a test can prove it uses an index. */
export const staffRatesQuery = (db: Db, staffId?: string) =>
  db
    .select()
    .from(t.staffRate)
    .where(staffId ? eq(t.staffRate.staffId, staffId) : undefined)
    .orderBy(asc(t.staffRate.staffId), asc(t.staffRate.effectiveDate));

/** Lists rate rows for one staff member, or for everyone, ordered by staff then effective date. */
export async function loadStaffRates(db: Db, staffId?: string): Promise<StaffHistory[]> {
  const rows = await staffRatesQuery(db, staffId);
  return rows.map((r) => ({
    id: r.id,
    staffId: r.staffId,
    effectiveDate: r.effectiveDate,
    hourlyRate: r.hourlyRate,
    weeklyCapacity: r.weeklyCapacity,
    ...optional('targetUtilization', r.targetUtilization),
  }));
}
