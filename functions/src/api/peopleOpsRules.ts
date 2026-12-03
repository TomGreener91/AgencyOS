// Whose leave and hardware a caller may change. The page actions in each route say what kind of change
// a caller may make; these rules say which records, using the same leave rules as the Leave page.
import type { HardwareItem, LeaveRequest, PermissionAction, PermissionId, Staff } from '@/types';
import { canModifyLeave, canReviewLeave, type LeaveActor } from '@/utils/leaveRules';
import { canAccess, isAdminStaff } from '@/utils/permissions';
import type { Db } from '../db/client';
import { loadPermissions, loadStaff } from '../db/records/staff';
import { ApiError } from './access';

/** The caller's staff record and a check against their merged roles. */
export interface Rights {
  staff: Staff;
  can: (pageId: PermissionId, action: PermissionAction) => boolean;
}

/** Loads the caller's roles once, for rules that need several of their actions. */
export async function rightsOf(db: Db, staffId: string): Promise<Rights> {
  const [staff] = await loadStaff(db, [staffId]);
  if (!staff) throw new ApiError(403, 'You do not have access to this page.');
  const permissions = await loadPermissions(db);
  return { staff, can: (pageId, action) => canAccess(staff, permissions, pageId, action) };
}

const leaveActorOf = ({ staff, can }: Rights): LeaveActor => ({
  id: staff.id,
  isAdmin: isAdminStaff(staff),
  canEditOwn: can('leave', 'edit_own'),
  canApproveReports: can('leave', 'approve_reports'),
  canApproveEveryone: can('leave', 'approve_everyone'),
});

const otherOwner = (): ApiError =>
  new ApiError(409, 'That leave request belongs to another staff member.');
const notYours = (): ApiError =>
  new ApiError(403, 'You can only change your own pending leave requests.');

const LEAVE_FIELDS = ['startDate', 'endDate', 'totalHours', 'leaveType'] as const;

/** Refuses a create that is not the caller's own pending request, unless they approve everyone; never replaces another person's request. */
export function assertLeaveCreate(
  rights: Rights,
  request: LeaveRequest,
  stored: LeaveRequest | undefined,
): void {
  if (stored && stored.staffId !== request.staffId) throw otherOwner();
  const actor = leaveActorOf(rights);
  if (actor.isAdmin || actor.canApproveEveryone) return;
  const ownPending = request.staffId === actor.id && request.status === 'Pending';
  if (!ownPending || !rights.can('leave', 'request_own'))
    throw new ApiError(403, 'You can only request leave for yourself.');
  if (stored && !canModifyLeave(actor, stored)) throw notYours();
}

/** Refuses an update that moves a request, reviews one the caller may not review, or edits one they may not change. */
export async function assertLeaveUpdate(
  db: Db,
  rights: Rights,
  request: LeaveRequest,
  stored: LeaveRequest,
): Promise<void> {
  if (request.staffId !== stored.staffId) throw otherOwner();
  const actor = leaveActorOf(rights);
  const reviewing = request.status !== stored.status;
  const editing = LEAVE_FIELDS.some((field) => request[field] !== stored[field]);
  if (reviewing) {
    const [requester] = await loadStaff(db, [stored.staffId]);
    if (!canReviewLeave(actor, stored, requester?.lineManagerId))
      throw new ApiError(403, 'You cannot review this leave request.');
  }
  if ((editing || !reviewing) && !canModifyLeave(actor, stored)) throw notYours();
}

/** Refuses withdrawing a request the caller may not change. */
export function assertLeaveDelete(rights: Rights, stored: LeaveRequest): void {
  if (!canModifyLeave(leaveActorOf(rights), stored)) throw notYours();
}

const sameDetails = (stored: HardwareItem, next: HardwareItem): boolean =>
  stored.name === next.name &&
  stored.type === next.type &&
  (stored.serialNumber ?? '') === (next.serialNumber ?? '') &&
  stored.condition === next.condition &&
  (stored.purchaseDate ?? '') === (next.purchaseDate ?? '') &&
  (next.archived === undefined || next.archived === Boolean(stored.archived));

/** Without manage_inventory, a caller may only check an item out (to themselves, or anyone with allocate) or back in. */
export function assertHardwareUpdate(
  rights: Rights,
  stored: HardwareItem,
  next: HardwareItem,
): void {
  if (rights.can('hardware', 'manage_inventory')) return;
  const allocate = rights.can('hardware', 'allocate');
  const me = rights.staff.id;
  const usable = !stored.archived && sameDetails(stored, next);
  const checkOut =
    !stored.assignedUserId &&
    Boolean(next.assignedUserId) &&
    next.officeId === stored.officeId &&
    (allocate || (rights.can('hardware', 'checkout') && next.assignedUserId === me));
  const checkIn =
    Boolean(stored.assignedUserId) &&
    !next.assignedUserId &&
    (allocate || (rights.can('hardware', 'checkin') && stored.assignedUserId === me));
  if (!usable || !(checkOut || checkIn))
    throw new ApiError(403, 'You can only check hardware out or in.');
}
