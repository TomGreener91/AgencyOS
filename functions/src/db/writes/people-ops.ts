// Writes leave requests and hardware. A create replaces any record with the same id, as the app's
// old store did; an update or archive reports whether the record existed.
import { and, eq } from 'drizzle-orm';
import type { HardwareItem, LeaveRequest } from '@/types';
import type { Db } from '../client';
import * as t from '../schema';
import { none } from '../values';

const leaveColumns = (request: LeaveRequest) => ({
  startDate: request.startDate,
  endDate: request.endDate,
  totalHours: request.totalHours,
  leaveType: request.leaveType,
  status: request.status,
});

const hardwareColumns = (item: HardwareItem) => ({
  name: item.name,
  type: item.type,
  serialNumber: none(item.serialNumber),
  condition: item.condition,
  officeId: item.officeId,
  assignedTo: none(item.assignedUserId),
  purchaseDate: none(item.purchaseDate),
});

/** Creates a leave request, replacing one of the same staff member that already has its id; false when the id is another staff member's. */
export async function createLeaveRequest(db: Db, request: LeaveRequest): Promise<boolean> {
  const saved = await db
    .insert(t.leaveRequest)
    .values({ id: request.id, staffId: request.staffId, ...leaveColumns(request) })
    .onConflictDoUpdate({
      target: t.leaveRequest.id,
      set: leaveColumns(request),
      setWhere: eq(t.leaveRequest.staffId, request.staffId),
    })
    .returning({ id: t.leaveRequest.id });
  return saved.length > 0;
}

/** Updates a leave request of that staff member; false when there is none. */
export async function updateLeaveRequest(db: Db, request: LeaveRequest): Promise<boolean> {
  const updated = await db
    .update(t.leaveRequest)
    .set(leaveColumns(request))
    .where(and(eq(t.leaveRequest.id, request.id), eq(t.leaveRequest.staffId, request.staffId)))
    .returning({ id: t.leaveRequest.id });
  return updated.length > 0;
}

/** Deletes one leave request; a request that is already gone is not an error. */
export async function deleteLeaveRequest(db: Db, id: string): Promise<void> {
  await db.delete(t.leaveRequest).where(eq(t.leaveRequest.id, id));
}

/** Creates a hardware item, replacing one that already has its id. */
export async function createHardware(db: Db, item: HardwareItem): Promise<void> {
  const archived = item.archived ?? false;
  await db
    .insert(t.hardware)
    .values({ id: item.id, ...hardwareColumns(item), archived })
    .onConflictDoUpdate({ target: t.hardware.id, set: { ...hardwareColumns(item), archived } });
}

/** Updates a hardware item (unassigned when it has no assignee); the archive flag only changes when the item carries one. False when there is none. */
export async function updateHardware(db: Db, item: HardwareItem): Promise<boolean> {
  const updated = await db
    .update(t.hardware)
    .set({
      ...hardwareColumns(item),
      ...(item.archived === undefined ? {} : { archived: item.archived }),
    })
    .where(eq(t.hardware.id, item.id))
    .returning({ id: t.hardware.id });
  return updated.length > 0;
}

/** Archives a hardware item, as the app always has; false when there is none. */
export async function archiveHardware(db: Db, id: string): Promise<boolean> {
  const updated = await db
    .update(t.hardware)
    .set({ archived: true })
    .where(eq(t.hardware.id, id))
    .returning({ id: t.hardware.id });
  return updated.length > 0;
}
