import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { dataService } from '@/services/data.service';
import type { StaffLeaveAllowanceRecord } from '@/services/types';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useStaffStore } from '@/stores/staff.store';
import { useToastStore } from '@/stores/toast.store';
import type { LeaveAllowance, LeaveRequest, LeaveType, Staff } from '@/types';
import { formatDateKey, getWorkingDaysCount, parseLocalDate } from '@/utils/date';
import { createEntityId } from '@/utils/id';
import { canModifyLeave, canReviewLeave, type LeaveActor } from '@/utils/leaveRules';
import { logger } from '@/utils/logger';

const STANDARD_DAY_HOURS = 8;
const MS_PER_DAY = 86_400_000;

export type LeaveTabId = 'my_leave' | 'team_approvals' | 'all_leave' | 'balances';

export interface LeaveFormPayload {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  totalHours: number;
}

export interface StaffAllowanceSummary {
  staff: Staff;
  teamName: string;
  allowance: number;
  takenHours: number;
  pendingHours: number;
  remaining: number;
}

/**
 * Manages leave balances, scoped request queries, approval hierarchy rules, and mutations.
 */
export const useLeave = () => {
  const authStore = useAuthStore();
  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { currentUser, isAdmin } = storeToRefs(authStore);
  const { teams, offices } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);

  const currentYear = new Date().getFullYear();
  const selectedYear = ref(currentYear);
  const activeTab = ref<LeaveTabId>('my_leave');
  const filterTeam = ref('all');
  const filterOffice = ref('all');

  const leaveRequests = ref<LeaveRequest[]>([]);
  const ownAllowances = ref<StaffLeaveAllowanceRecord[]>([]);
  const loading = ref(true);
  const processing = ref(false);

  const canRequest = computed(() => authStore.hasAccess('leave', 'request_own'));
  const canEditOwn = computed(() => authStore.hasAccess('leave', 'edit_own'));
  const canViewReports = computed(() => authStore.hasAccess('leave', 'view_reports'));
  const canApproveReports = computed(() => authStore.hasAccess('leave', 'approve_reports'));
  const canViewDepartment = computed(() => authStore.hasAccess('leave', 'view_department'));
  const canViewEveryone = computed(() => authStore.hasAccess('leave', 'view_everyone'));
  const canApproveEveryone = computed(() => authStore.hasAccess('leave', 'approve_everyone'));
  const canManageAllowances = computed(() => authStore.hasAccess('leave', 'manage_allowances'));
  const canApprove = computed(() => canApproveReports.value || canApproveEveryone.value);

  const leaveActor = computed<LeaveActor | null>(() =>
    currentUser.value
      ? {
          id: currentUser.value.id,
          isAdmin: isAdmin.value,
          canEditOwn: canEditOwn.value,
          canApproveReports: canApproveReports.value,
          canApproveEveryone: canApproveEveryone.value,
        }
      : null,
  );

  const needsOrgScope = computed(
    () =>
      isAdmin.value ||
      canApprove.value ||
      canViewReports.value ||
      canViewDepartment.value ||
      canViewEveryone.value ||
      canManageAllowances.value,
  );

  const yearOptions = computed(() => [
    currentYear - 2,
    currentYear - 1,
    currentYear,
    currentYear + 1,
    currentYear + 2,
  ]);

  const loadData = async (): Promise<void> => {
    const user = currentUser.value;
    if (!user) {
      loading.value = false;
      return;
    }

    loading.value = true;
    try {
      if (!needsOrgScope.value) {
        const [myRequests, myAllowances] = await Promise.all([
          dataService.getLeaveRequestsByStaff(user.id),
          dataService.getStaffAllowances(user.id),
          configStore.ensureLoaded(),
        ]);
        leaveRequests.value = myRequests;
        ownAllowances.value = myAllowances;
      } else {
        const [allRequests] = await Promise.all([
          dataService.getLeaveRequests(),
          staffStore.loadStaffDirectory(false),
          configStore.ensureLoaded(),
        ]);
        leaveRequests.value = allRequests;
      }
    } catch (err: unknown) {
      logger.error('Failed to load leave data:', err);
      toastStore.error('Unable to load leave records.');
    } finally {
      loading.value = false;
    }
  };

  onMounted(() => {
    void loadData();
  });

  const staffLookup = computed(() => {
    const map = new Map<string, Staff>();
    for (const member of staffList.value) {
      map.set(member.id, member);
    }
    if (currentUser.value && !map.has(currentUser.value.id)) {
      map.set(currentUser.value.id, currentUser.value);
    }
    return map;
  });

  const teamLookup = computed(() => new Map(teams.value.map((t) => [t.id, t])));

  const currentUserAllowances = computed<LeaveAllowance[]>(() => {
    const user = currentUser.value;
    if (!user) return [];
    if (!needsOrgScope.value) return ownAllowances.value;
    return staffLookup.value.get(user.id)?.leaveAllowances ?? user.leaveAllowances ?? [];
  });

  /**
   * Estimates working hours across an inclusive date range using the staff member's schedule.
   */
  const calculateHoursEstimate = (startStr: string, endStr: string): number => {
    if (!startStr || !endStr) return STANDARD_DAY_HOURS;
    const start = parseLocalDate(startStr);
    const end = parseLocalDate(endStr);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return 0;
    }
    const workingDays = getWorkingDaysCount(start, end, currentUser.value?.workingDays);
    return workingDays * STANDARD_DAY_HOURS;
  };

  /**
   * Computes pro-rated leave hours falling inside a given calendar year.
   */
  const calculateLeaveHoursForYear = (
    req: LeaveRequest,
    year: number,
    workingDays?: number[],
  ): number => {
    const s = parseLocalDate(req.startDate);
    const e = parseLocalDate(req.endDate);
    const yStart = new Date(year, 0, 1, 0, 0, 0, 0);
    const yEnd = new Date(year, 11, 31, 0, 0, 0, 0);

    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < yStart || s > yEnd) {
      return 0;
    }
    if (s >= yStart && e <= yEnd) {
      return req.totalHours;
    }

    const clampStart = s < yStart ? yStart : s;
    const clampEnd = e > yEnd ? yEnd : e;
    const totalWorkingDays = getWorkingDaysCount(s, e, workingDays);
    if (totalWorkingDays > 0) {
      const overlapWorkingDays = getWorkingDaysCount(clampStart, clampEnd, workingDays);
      return (overlapWorkingDays / totalWorkingDays) * req.totalHours;
    }

    const totalCalendarDays = Math.max(1, Math.round((e.getTime() - s.getTime()) / MS_PER_DAY) + 1);
    const overlapCalendarDays = Math.max(
      0,
      Math.round((clampEnd.getTime() - clampStart.getTime()) / MS_PER_DAY) + 1,
    );
    return (overlapCalendarDays / totalCalendarDays) * req.totalHours;
  };

  const computeStaffYearStats = (
    staffId: string,
    allowances: LeaveAllowance[],
    workingDays?: number[],
  ) => {
    const year = selectedYear.value;
    const allowanceObj = allowances.find((a) => a.year === year);
    const allowance = allowanceObj
      ? (allowanceObj.base || 0) +
        (allowanceObj.brought || 0) -
        (allowanceObj.sold || 0) +
        (allowanceObj.carryOver || 0)
      : 0;

    const annualForStaff = leaveRequests.value.filter(
      (req) => req.staffId === staffId && req.leaveType === 'Annual',
    );

    const takenHours =
      Math.round(
        annualForStaff
          .filter((req) => req.status === 'Approved')
          .reduce((sum, req) => sum + calculateLeaveHoursForYear(req, year, workingDays), 0) * 10,
      ) / 10;

    const pendingHours =
      Math.round(
        annualForStaff
          .filter((req) => req.status === 'Pending')
          .reduce((sum, req) => sum + calculateLeaveHoursForYear(req, year, workingDays), 0) * 10,
      ) / 10;

    const remaining = Math.max(0, Math.round((allowance - takenHours - pendingHours) * 10) / 10);

    return { allowance, takenHours, pendingHours, remaining };
  };

  const myStats = computed(() => {
    const user = currentUser.value;
    if (!user) return { allowance: 0, takenHours: 0, pendingHours: 0, remaining: 0 };
    return computeStaffYearStats(user.id, currentUserAllowances.value, user.workingDays);
  });

  const myLeaves = computed(() => {
    const user = currentUser.value;
    if (!user) return [];
    const yStart = `${selectedYear.value}-01-01`;
    const yEnd = `${selectedYear.value}-12-31`;
    return leaveRequests.value
      .filter(
        (req) =>
          req.staffId === user.id &&
          req.startDate.slice(0, 10) <= yEnd &&
          req.endDate.slice(0, 10) >= yStart,
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  });

  const teamLeaves = computed(() => {
    const user = currentUser.value;
    if (!user) return [];

    const filtered = leaveRequests.value.filter((req) => {
      if (isAdmin.value || canApproveEveryone.value || canViewEveryone.value) {
        return true;
      }
      const requester = staffLookup.value.get(req.staffId);
      const isDirectReport =
        (canViewReports.value || canApproveReports.value) && requester?.lineManagerId === user.id;
      const isDepartmentPeer = canViewDepartment.value && requester?.teamId === user.teamId;
      return isDirectReport || isDepartmentPeer;
    });

    return [...filtered].sort((a, b) => {
      if (a.status === 'Pending' && b.status !== 'Pending') return -1;
      if (a.status !== 'Pending' && b.status === 'Pending') return 1;
      return b.startDate.localeCompare(a.startDate);
    });
  });

  /**
   * Determines whether the current user is allowed to approve or reject a given leave request (blocking self-approval).
   */
  const canReviewRequest = (req: LeaveRequest): boolean => {
    if (!leaveActor.value) return false;
    const requester = staffLookup.value.get(req.staffId);
    return canReviewLeave(leaveActor.value, req, requester?.lineManagerId);
  };

  /**
   * Determines whether the active user may edit or withdraw a leave request (non-admins limited to own Pending requests).
   */
  const canModifyRequest = (req: LeaveRequest): boolean =>
    leaveActor.value ? canModifyLeave(leaveActor.value, req) : false;

  const pendingApprovalCount = computed(
    () => teamLeaves.value.filter((req) => canReviewRequest(req)).length,
  );

  const visibleTabs = computed(() => {
    const tabs: Array<{ id: LeaveTabId; label: string; badge?: number }> = [
      { id: 'my_leave', label: 'My Leave' },
    ];

    if (
      isAdmin.value ||
      canApprove.value ||
      canViewReports.value ||
      canViewDepartment.value ||
      canViewEveryone.value
    ) {
      tabs.push({
        id: 'team_approvals',
        label: canApprove.value ? 'Approvals' : 'Team Access',
        badge: pendingApprovalCount.value > 0 ? pendingApprovalCount.value : undefined,
      });
    }

    if (isAdmin.value || canViewEveryone.value) {
      tabs.push({ id: 'all_leave', label: 'All Requests' });
    }

    if (isAdmin.value || canViewEveryone.value || canManageAllowances.value) {
      tabs.push({ id: 'balances', label: 'Balances' });
    }

    return tabs;
  });

  const allRequestsFiltered = computed(() => {
    const yStart = `${selectedYear.value}-01-01`;
    const yEnd = `${selectedYear.value}-12-31`;
    return leaveRequests.value
      .filter((req) => {
        const overlapsYear =
          req.startDate.slice(0, 10) <= yEnd && req.endDate.slice(0, 10) >= yStart;
        if (!overlapsYear) return false;
        const member = staffLookup.value.get(req.staffId);
        if (filterTeam.value !== 'all' && member?.teamId !== filterTeam.value) return false;
        if (filterOffice.value !== 'all' && member?.officeId !== filterOffice.value) return false;
        return true;
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  });

  const staffAllowanceSummaries = computed<StaffAllowanceSummary[]>(() => {
    return staffList.value
      .filter((member) => {
        if (member.archived) return false;
        if (filterTeam.value !== 'all' && member.teamId !== filterTeam.value) return false;
        if (filterOffice.value !== 'all' && member.officeId !== filterOffice.value) return false;
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((member) => {
        const computedStats = computeStaffYearStats(
          member.id,
          member.leaveAllowances ?? [],
          member.workingDays,
        );
        return {
          staff: member,
          teamName: teamLookup.value.get(member.teamId)?.name ?? 'Unassigned',
          ...computedStats,
        };
      });
  });

  /**
   * Validates and creates or updates a leave request while protecting approved requests from silent edits.
   */
  const saveLeaveRequest = async (
    payload: LeaveFormPayload,
    editingLeave: LeaveRequest | null,
  ): Promise<{ ok: boolean; error?: string }> => {
    const user = currentUser.value;
    if (!user) return { ok: false, error: 'You must be signed in.' };
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };

    if (editingLeave) {
      if (!canModifyRequest(editingLeave)) {
        return { ok: false, error: 'Only pending requests can be modified.' };
      }
    } else if (!canRequest.value) {
      return { ok: false, error: 'You do not have permission to request leave.' };
    }

    if (!payload.startDate || !payload.endDate) {
      return { ok: false, error: 'Start and end dates are required.' };
    }
    if (payload.endDate < payload.startDate) {
      return { ok: false, error: 'End date cannot be earlier than start date.' };
    }
    if (!Number.isFinite(payload.totalHours) || payload.totalHours <= 0) {
      return { ok: false, error: 'Total hours must be greater than zero.' };
    }

    processing.value = true;
    try {
      if (editingLeave) {
        const updated: LeaveRequest = {
          ...editingLeave,
          leaveType: payload.leaveType,
          startDate: payload.startDate,
          endDate: payload.endDate,
          totalHours: payload.totalHours,
        };
        await dataService.updateLeaveRequest(updated);
        leaveRequests.value = leaveRequests.value.map((r) => (r.id === updated.id ? updated : r));
        toastStore.success('Leave request updated.');
      } else {
        const created: LeaveRequest = {
          id: createEntityId('lv'),
          staffId: user.id,
          leaveType: payload.leaveType,
          startDate: payload.startDate,
          endDate: payload.endDate,
          totalHours: payload.totalHours,
          status: 'Pending',
        };
        await dataService.addLeaveRequest(created);
        leaveRequests.value = [created, ...leaveRequests.value];
        toastStore.success('Leave request submitted.');
      }
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to save leave request:', err);
      return { ok: false, error: 'Unable to save leave request. Please try again.' };
    } finally {
      processing.value = false;
    }
  };

  /**
   * Approves or rejects a pending leave request after verifying authorization and blocking self-approval.
   */
  const updateLeaveStatus = async (
    req: LeaveRequest,
    status: 'Approved' | 'Rejected',
  ): Promise<boolean> => {
    if (!canReviewRequest(req)) {
      toastStore.error('You are not authorized to review this leave request.');
      return false;
    }
    if (processing.value) return false;

    processing.value = true;
    try {
      const updated: LeaveRequest = { ...req, status };
      await dataService.updateLeaveRequest(updated);
      leaveRequests.value = leaveRequests.value.map((item) =>
        item.id === updated.id ? updated : item,
      );
      toastStore.success(`Leave request ${status.toLowerCase()}.`);
      return true;
    } catch (err: unknown) {
      logger.error('Failed to update leave status:', err);
      toastStore.error('Unable to update leave request status.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  /**
   * Withdraws a pending leave request when permitted.
   */
  const withdrawLeaveRequest = async (req: LeaveRequest): Promise<boolean> => {
    if (!canModifyRequest(req)) {
      toastStore.error('You are not authorized to withdraw this leave request.');
      return false;
    }
    if (processing.value) return false;

    processing.value = true;
    try {
      await dataService.deleteLeaveRequest(req.id);
      leaveRequests.value = leaveRequests.value.filter((item) => item.id !== req.id);
      toastStore.success('Leave request withdrawn.');
      return true;
    } catch (err: unknown) {
      logger.error('Failed to withdraw leave request:', err);
      toastStore.error('Unable to withdraw leave request.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  const defaultTodayKey = (): string => formatDateKey(new Date());

  return {
    currentUser,
    currentYear,
    selectedYear,
    yearOptions,
    activeTab,
    filterTeam,
    filterOffice,
    teams,
    offices,
    staffLookup,
    loading,
    processing,
    canRequest,
    canApprove,
    visibleTabs,
    myStats,
    myLeaves,
    teamLeaves,
    allRequestsFiltered,
    staffAllowanceSummaries,
    canReviewRequest,
    canModifyRequest,
    calculateHoursEstimate,
    calculateLeaveHoursForYear,
    saveLeaveRequest,
    updateLeaveStatus,
    withdrawLeaveRequest,
    defaultTodayKey,
  };
};
