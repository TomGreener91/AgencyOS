// Whose leave requests a staff member may review or change. Shared by the Leave page and the API, so
// the server refuses exactly what the browser hides.
import type { LeaveRequest } from '@/types';

/** The leave actions of the person acting, resolved from their roles. */
export interface LeaveActor {
  id: string;
  isAdmin: boolean;
  canEditOwn: boolean;
  canApproveReports: boolean;
  canApproveEveryone: boolean;
}

type RequestOwner = Pick<LeaveRequest, 'staffId' | 'status'>;

/** Whether the actor may approve or reject a request: it is pending, not their own, and theirs to review. */
export const canReviewLeave = (
  actor: LeaveActor,
  request: RequestOwner,
  requesterLineManagerId: string | undefined,
): boolean => {
  if (request.status !== 'Pending' || request.staffId === actor.id) return false;
  if (actor.isAdmin || actor.canApproveEveryone) return true;
  return actor.canApproveReports && requesterLineManagerId === actor.id;
};

/** Whether the actor may edit or withdraw a request: admins any, everyone else only their own pending one. */
export const canModifyLeave = (actor: LeaveActor, request: RequestOwner): boolean => {
  if (actor.isAdmin) return true;
  return request.staffId === actor.id && request.status === 'Pending' && actor.canEditOwn;
};
