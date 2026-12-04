// Writes staff: the profile row, its permission sets, leave allowances and rate history. A save is
// several statements, so the route runs it in one transaction.
import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { LeaveAllowance, Staff, StaffHistory } from '@/types';
import type { StaffFinancialConfig } from '@/services/types';
import { getStaffHistoryForDate } from '@/utils/capacity';
import type { Db } from '../client';
import { loadStaffRates } from '../records/staff';
import * as t from '../schema';
import { none } from '../values';
import { replaceRows, unique, type Tx } from './crm';

/** The staff columns a save writes. The sign-in id and photo are written only when the record carries one. */
const profileOf = (staff: Staff) => ({
  fullName: staff.fullName,
  email: staff.email,
  jobTitle: none(staff.jobTitle),
  teamId: none(staff.teamId),
  officeId: none(staff.officeId),
  lineManagerId: none(staff.lineManagerId),
  workingDays: staff.workingDays,
  startDate: none(staff.startDate),
  endDate: none(staff.endDate),
  archived: staff.archived ?? false,
  ...(none(staff.authUid) === null ? {} : { authUid: staff.authUid }),
  ...(none(staff.avatarUrl) === null ? {} : { avatarUrl: staff.avatarUrl }),
});

/** Creates or replaces one leave allowance for a year. */
export async function saveAllowance(
  db: Db,
  staffId: string,
  allowance: LeaveAllowance,
): Promise<void> {
  const { year, ...amounts } = allowance;
  await db
    .insert(t.leaveAllowance)
    .values({ staffId, year, ...amounts })
    .onConflictDoUpdate({
      target: [t.leaveAllowance.staffId, t.leaveAllowance.year],
      set: amounts,
    });
}

const saveAllowances = async (
  tx: Tx,
  staffId: string,
  allowances: LeaveAllowance[] | undefined,
): Promise<void> => {
  for (const allowance of allowances ?? []) await saveAllowance(tx, staffId, allowance);
};

const setPermissions = (tx: Tx, staffId: string, permissionIds: string[]): Promise<void> =>
  replaceRows(
    tx,
    t.staffPermission,
    t.staffPermission.staffId,
    staffId,
    unique(permissionIds).map((permissionId) => ({ staffId, permissionId })),
  );

const rateValues = (config: StaffFinancialConfig) => ({
  hourlyRate: config.hourlyRate,
  weeklyCapacity: config.weeklyCapacity,
  targetUtilization: config.targetUtilization,
});

/** Creates a staff member with their permission sets, allowances and one rate row at their start date. */
export async function createStaff(
  tx: Tx,
  staff: Staff,
  config: StaffFinancialConfig,
  effectiveDate: string,
): Promise<void> {
  await tx.insert(t.staff).values({ id: staff.id, ...profileOf(staff) });
  await setPermissions(tx, staff.id, staff.permissionIds ?? []);
  await saveAllowances(tx, staff.id, staff.leaveAllowances);
  await tx.insert(t.staffRate).values({
    id: `hist_${randomUUID()}`,
    staffId: staff.id,
    effectiveDate: none(staff.startDate) ?? effectiveDate,
    ...rateValues(config),
  });
}

/** Links a staff member to a sign-in id the API just created, unless they already have one. */
export async function bindStaffSignIn(db: Db, staffId: string, authUid: string): Promise<void> {
  await db
    .update(t.staff)
    .set({ authUid })
    .where(and(eq(t.staff.id, staffId), isNull(t.staff.authUid)));
}

/** Rate rows for one staff member up to a day, oldest first. */
const ratesUpTo = async (tx: Tx, staffId: string, day: string): Promise<StaffHistory[]> =>
  (await loadStaffRates(tx, staffId)).filter((h) => h.effectiveDate <= day);

/** Writes a full rate row for `effectiveDate` when `config` differs from the rate in force then; a second change that day updates that row. */
const recordRateChange = async (
  tx: Tx,
  staffId: string,
  config: StaffFinancialConfig,
  effectiveDate: string,
): Promise<void> => {
  const history = await ratesUpTo(tx, staffId, effectiveDate);
  const current = getStaffHistoryForDate(staffId, effectiveDate, history);
  const unchanged =
    current !== undefined &&
    current.hourlyRate === config.hourlyRate &&
    current.weeklyCapacity === config.weeklyCapacity &&
    current.targetUtilization === config.targetUtilization;
  if (unchanged) return;
  const sameDay = history.find((h) => h.effectiveDate === effectiveDate);
  if (sameDay) {
    await tx.update(t.staffRate).set(rateValues(config)).where(eq(t.staffRate.id, sameDay.id));
  } else {
    await tx
      .insert(t.staffRate)
      .values({ id: `hist_${randomUUID()}`, staffId, effectiveDate, ...rateValues(config) });
  }
};

/** Updates a staff member, replaces their permission sets, upserts their allowances and records a rate change; false when there is no such member. */
export async function updateStaff(
  tx: Tx,
  staff: Staff,
  config: StaffFinancialConfig,
  effectiveDate: string,
): Promise<boolean> {
  const updated = await tx
    .update(t.staff)
    .set(profileOf(staff))
    .where(eq(t.staff.id, staff.id))
    .returning({ id: t.staff.id });
  if (updated.length === 0) return false;
  if (staff.permissionIds) await setPermissions(tx, staff.id, staff.permissionIds);
  await saveAllowances(tx, staff.id, staff.leaveAllowances);
  await recordRateChange(tx, staff.id, config, effectiveDate);
  return true;
}

/** Sets a staff member's photo address; false when there is no such member. */
export async function saveAvatar(db: Db, staffId: string, avatarUrl: string): Promise<boolean> {
  const updated = await db
    .update(t.staff)
    .set({ avatarUrl })
    .where(eq(t.staff.id, staffId))
    .returning({ id: t.staff.id });
  return updated.length > 0;
}

/** Archives a staff member and keeps the row; false when there is no such member. */
export async function archiveStaff(db: Db, staffId: string): Promise<boolean> {
  const updated = await db
    .update(t.staff)
    .set({ archived: true })
    .where(eq(t.staff.id, staffId))
    .returning({ id: t.staff.id });
  return updated.length > 0;
}

/** Moves a staff member to a team ('' for none) and changes nothing else; false when there is no such member. */
export async function saveStaffTeam(db: Db, staffId: string, teamId: string): Promise<boolean> {
  const updated = await db
    .update(t.staff)
    .set({ teamId: none(teamId) })
    .where(eq(t.staff.id, staffId))
    .returning({ id: t.staff.id });
  return updated.length > 0;
}
