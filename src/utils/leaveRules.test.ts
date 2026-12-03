import { describe, expect, it } from 'vitest';
import { canModifyLeave, canReviewLeave, type LeaveActor } from '@/utils/leaveRules';

const actor = (overrides: Partial<LeaveActor> = {}): LeaveActor => ({
  id: 'st_max',
  isAdmin: false,
  canEditOwn: false,
  canApproveReports: false,
  canApproveEveryone: false,
  ...overrides,
});

const pending = { staffId: 'st_cat', status: 'Pending' as const };

describe('canReviewLeave', () => {
  it("lets a line manager with approve_reports review a report's pending request", () => {
    expect(canReviewLeave(actor({ canApproveReports: true }), pending, 'st_max')).toBe(true);
  });

  it('refuses approve_reports for someone who is not the line manager', () => {
    expect(canReviewLeave(actor({ canApproveReports: true }), pending, 'st_other')).toBe(false);
  });

  it('lets approve_everyone and admins review anyone', () => {
    expect(canReviewLeave(actor({ canApproveEveryone: true }), pending, undefined)).toBe(true);
    expect(canReviewLeave(actor({ isAdmin: true }), pending, undefined)).toBe(true);
  });

  it('refuses reviewing your own request, even as an admin', () => {
    const own = { staffId: 'st_max', status: 'Pending' as const };
    expect(canReviewLeave(actor({ isAdmin: true }), own, undefined)).toBe(false);
  });

  it('refuses a request that is no longer pending', () => {
    const decided = { ...pending, status: 'Approved' as const };
    expect(canReviewLeave(actor({ isAdmin: true }), decided, 'st_max')).toBe(false);
  });
});

describe('canModifyLeave', () => {
  it('lets edit_own change your own pending request only', () => {
    const me = actor({ id: 'st_cat', canEditOwn: true });
    expect(canModifyLeave(me, pending)).toBe(true);
    expect(canModifyLeave(me, { ...pending, status: 'Approved' })).toBe(false);
    expect(canModifyLeave(me, { ...pending, staffId: 'st_dan' })).toBe(false);
  });

  it('refuses your own pending request without edit_own', () => {
    expect(canModifyLeave(actor({ id: 'st_cat' }), pending)).toBe(false);
  });

  it('lets an admin change any request', () => {
    expect(canModifyLeave(actor({ isAdmin: true }), { ...pending, status: 'Approved' })).toBe(true);
  });
});
