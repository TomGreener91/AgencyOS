// Reads leave requests and hardware as the app's own records. Dates are plain `YYYY-MM-DD` text.
import { asc, eq } from 'drizzle-orm';
import type { HardwareItem, LeaveRequest } from '@/types';
import type { Db } from '../client';
import * as t from '../schema';
import { optional } from './crm';

const toLeave = (row: typeof t.leaveRequest.$inferSelect): LeaveRequest => ({
  id: row.id,
  staffId: row.staffId,
  startDate: row.startDate,
  endDate: row.endDate,
  totalHours: row.totalHours,
  leaveType: row.leaveType,
  status: row.status,
});

const toHardware = (row: typeof t.hardware.$inferSelect): HardwareItem => ({
  id: row.id,
  name: row.name,
  serialNumber: row.serialNumber ?? '',
  type: row.type,
  officeId: row.officeId,
  condition: row.condition,
  ...optional('assignedUserId', row.assignedTo),
  ...optional('purchaseDate', row.purchaseDate),
  ...(row.archived ? { archived: true } : {}),
});

/** The leave read, kept apart so a test can prove it uses an index. */
export const leaveQuery = (db: Db, staffId?: string) =>
  db
    .select()
    .from(t.leaveRequest)
    .where(staffId ? eq(t.leaveRequest.staffId, staffId) : undefined)
    .orderBy(asc(t.leaveRequest.id));

/** The hardware read, kept apart so a test can prove it uses an index. */
export const hardwareQuery = (db: Db, assignedTo?: string) =>
  db
    .select()
    .from(t.hardware)
    .where(assignedTo ? eq(t.hardware.assignedTo, assignedTo) : undefined)
    .orderBy(asc(t.hardware.id));

/** Lists leave requests for one staff member, or for everyone, in id order. */
export async function loadLeaveRequests(db: Db, staffId?: string): Promise<LeaveRequest[]> {
  return (await leaveQuery(db, staffId)).map(toLeave);
}

/** Loads one leave request by id, or undefined when it does not exist. */
export async function loadLeaveRequest(db: Db, id: string): Promise<LeaveRequest | undefined> {
  const [row] = await db.select().from(t.leaveRequest).where(eq(t.leaveRequest.id, id));
  return row && toLeave(row);
}

/** Lists hardware (archived included) assigned to one staff member, or all of it, in id order. */
export async function loadHardware(db: Db, assignedTo?: string): Promise<HardwareItem[]> {
  return (await hardwareQuery(db, assignedTo)).map(toHardware);
}

/** Loads one hardware item by id, or undefined when it does not exist. */
export async function loadHardwareItem(db: Db, id: string): Promise<HardwareItem | undefined> {
  const [row] = await db.select().from(t.hardware).where(eq(t.hardware.id, id));
  return row && toHardware(row);
}
