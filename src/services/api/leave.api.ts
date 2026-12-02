import { apiGet, apiSend } from '@/services/api.service';
import type { LeaveRequest } from '@/types';

const address = (id: string): string => `/leave/requests/${encodeURIComponent(id)}`;

/** Lists leave requests for one staff member, or for everyone when no id is given. */
export const getLeaveRequests = async (staffId?: string): Promise<LeaveRequest[]> =>
  (await apiGet<{ requests: LeaveRequest[] }>('/leave/requests', { staffId })).requests;

/** Creates a leave request and returns the stored record. */
export const addLeaveRequest = async (request: LeaveRequest): Promise<LeaveRequest> =>
  (await apiSend<{ request: LeaveRequest }>('POST', '/leave/requests', { request })).request;

/** Saves a leave request and returns the stored record. */
export const saveLeaveRequest = async (request: LeaveRequest): Promise<LeaveRequest> =>
  (await apiSend<{ request: LeaveRequest }>('PUT', address(request.id), { request })).request;

/** Deletes a leave request. */
export const removeLeaveRequest = async (id: string): Promise<void> => {
  await apiSend<void>('DELETE', address(id));
};
