import { storeToRefs } from 'pinia';
import { computed, ref, watch } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useStaffStore } from '@/stores/staff.store';
import { useToastStore } from '@/stores/toast.store';
import type { Allocation, HardwareItem, LeaveAllowance, LeaveRequest, Project } from '@/types';
import {
  addDays,
  formatDateKey,
  getMonday,
  getWorkingDaysCount,
  parseLocalDate,
} from '@/utils/date';
import { logger } from '@/utils/logger';
import { byNewestProject } from '@/utils/project';

const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export interface WeeklyProjectHours {
  confirmed: number;
  provisional: number;
  total: number;
}

/**
 * Loads scoped personal schedule, assets, and leave data for MyDataView.
 */
export const useMyData = () => {
  const authStore = useAuthStore();
  const configStore = useConfigStore();
  const toastStore = useToastStore();
  const staffStore = useStaffStore();

  const { currentUser } = storeToRefs(authStore);
  const { teams, offices, regions } = storeToRefs(configStore);

  const allocations = ref<Allocation[]>([]);
  const projects = ref<Project[]>([]);
  const leaveRequests = ref<LeaveRequest[]>([]);
  const hardware = ref<HardwareItem[]>([]);
  const leaveAllowances = ref<LeaveAllowance[]>([]);
  const loading = ref(true);
  const updatingAvatar = ref(false);

  const currentYear = new Date().getFullYear();
  let loadSequence = 0;

  const canEditAvatar = computed(() => authStore.hasAccess('my_data', 'edit_avatar'));

  const userTeam = computed(() => teams.value.find((t) => t.id === currentUser.value?.teamId));
  const userOffice = computed(() =>
    offices.value.find((o) => o.id === currentUser.value?.officeId),
  );
  const userRegion = computed(() =>
    userOffice.value ? regions.value.find((r) => r.id === userOffice.value?.regionId) : undefined,
  );

  const monday = computed(() => getMonday(new Date()));

  const thisWeekRange = computed(() => {
    const start = monday.value;
    const end = addDays(start, 6);
    return { start, end, startStr: formatDateKey(start), endStr: formatDateKey(end) };
  });

  const nextWeekRange = computed(() => {
    const start = addDays(monday.value, 7);
    const end = addDays(start, 6);
    return { start, end, startStr: formatDateKey(start), endStr: formatDateKey(end) };
  });

  const loadPersonalData = async (userId: string): Promise<void> => {
    const seq = ++loadSequence;
    loading.value = true;

    try {
      const [userAllocs, allProjects, userLeave, userHardware, userAllowances] = await Promise.all([
        dataService.getAllocationsByStaff(userId),
        dataService.getProjects(),
        dataService.getLeaveRequestsByStaff(userId),
        dataService.getHardwareByStaff(userId),
        dataService.getStaffAllowances(userId),
        configStore.ensureLoaded(),
      ]);

      if (seq !== loadSequence) return;

      allocations.value = userAllocs;
      projects.value = allProjects;
      leaveRequests.value = userLeave;
      hardware.value = userHardware.filter((item) => !item.archived);
      leaveAllowances.value = userAllowances;
    } catch (err: unknown) {
      if (seq !== loadSequence) return;
      logger.error('Failed to load personal workspace data:', err);
      toastStore.error('Unable to load your workspace data. Please refresh and try again.');
    } finally {
      if (seq === loadSequence) {
        loading.value = false;
      }
    }
  };

  watch(
    () => currentUser.value?.id,
    (userId) => {
      if (userId) {
        void loadPersonalData(userId);
      } else {
        loading.value = false;
      }
    },
    { immediate: true },
  );

  /**
   * Computes confirmed, provisional, and total allocated hours for a project inside a date range.
   */
  const getWeeklyHours = (
    projectId: string,
    startStr: string,
    endStr: string,
  ): WeeklyProjectHours => {
    const user = currentUser.value;
    if (!user) return { confirmed: 0, provisional: 0, total: 0 };

    const pStart = parseLocalDate(startStr);
    const pEnd = parseLocalDate(endStr);

    const userAllocations = allocations.value.filter(
      (a) =>
        a.projectId === projectId &&
        a.staffId === user.id &&
        (a.status === 'Confirmed' || a.status === 'Provisional'),
    );

    let confirmed = 0;
    let provisional = 0;

    for (const alloc of userAllocations) {
      const aStart = parseLocalDate(alloc.startDate);
      const aEnd = parseLocalDate(alloc.endDate);
      const oStart = aStart < pStart ? pStart : aStart;
      const oEnd = aEnd > pEnd ? pEnd : aEnd;

      if (oStart <= oEnd) {
        const totalDays = getWorkingDaysCount(aStart, aEnd, user.workingDays);
        if (totalDays > 0) {
          const overlapDays = getWorkingDaysCount(oStart, oEnd, user.workingDays);
          const hours = (alloc.hours / totalDays) * overlapDays;
          if (alloc.status === 'Provisional') {
            provisional += hours;
          } else {
            confirmed += hours;
          }
        }
      }
    }

    return {
      confirmed: Math.round(confirmed),
      provisional: Math.round(provisional),
      total: Math.round(confirmed + provisional),
    };
  };

  const getProjectsForRange = (startStr: string, endStr: string): Project[] => {
    const user = currentUser.value;
    if (!user) return [];
    const activeIds = new Set(
      allocations.value
        .filter(
          (a) =>
            a.staffId === user.id &&
            (a.status === 'Confirmed' || a.status === 'Provisional') &&
            a.startDate.slice(0, 10) <= endStr &&
            a.endDate.slice(0, 10) >= startStr,
        )
        .map((a) => a.projectId),
    );
    return projects.value.filter((project) => activeIds.has(project.id)).sort(byNewestProject);
  };

  const thisWeekProjects = computed(() =>
    getProjectsForRange(thisWeekRange.value.startStr, thisWeekRange.value.endStr),
  );

  const nextWeekProjects = computed(() =>
    getProjectsForRange(nextWeekRange.value.startStr, nextWeekRange.value.endStr),
  );

  const thisWeekTotalHours = computed(() =>
    thisWeekProjects.value.reduce(
      (sum, project) =>
        sum +
        getWeeklyHours(project.id, thisWeekRange.value.startStr, thisWeekRange.value.endStr).total,
      0,
    ),
  );

  const calculateLeaveHoursForYear = (req: LeaveRequest, year: number): number => {
    const user = currentUser.value;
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
    const totalWorkingDays = getWorkingDaysCount(s, e, user?.workingDays);
    if (totalWorkingDays > 0) {
      const overlapWorkingDays = getWorkingDaysCount(clampStart, clampEnd, user?.workingDays);
      return (overlapWorkingDays / totalWorkingDays) * req.totalHours;
    }

    const msPerDay = 86_400_000;
    const totalCalendarDays = Math.max(1, Math.round((e.getTime() - s.getTime()) / msPerDay) + 1);
    const overlapCalendarDays = Math.max(
      0,
      Math.round((clampEnd.getTime() - clampStart.getTime()) / msPerDay) + 1,
    );
    return (overlapCalendarDays / totalCalendarDays) * req.totalHours;
  };

  const stats = computed(() => {
    const allowanceObj = leaveAllowances.value.find((a) => a.year === currentYear);
    const allowance = allowanceObj
      ? (allowanceObj.base || 0) +
        (allowanceObj.brought || 0) -
        (allowanceObj.sold || 0) +
        (allowanceObj.carryOver || 0)
      : 0;

    const takenHours = leaveRequests.value
      .filter((r) => r.leaveType === 'Annual' && r.status === 'Approved')
      .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, currentYear), 0);

    const pendingHours = leaveRequests.value
      .filter((r) => r.leaveType === 'Annual' && r.status === 'Pending')
      .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, currentYear), 0);

    const remainingLeave = Math.max(
      0,
      Math.round((allowance - takenHours - pendingHours) * 10) / 10,
    );

    return {
      hardwareCount: hardware.value.length,
      pendingLeaveCount: leaveRequests.value.filter((l) => l.status === 'Pending').length,
      remainingLeave,
      allowance,
    };
  });

  const upcomingLeave = computed(() => {
    const todayKey = formatDateKey(new Date());
    return leaveRequests.value
      .filter((req) => req.status === 'Approved' && req.endDate.slice(0, 10) >= todayKey)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 3);
  });

  /**
   * Validates and uploads a new profile photo to Firebase Storage, updating the active user record.
   */
  const handleAvatarFileChange = async (event: Event): Promise<void> => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const user = currentUser.value;

    if (!file || !user) return;

    if (!canEditAvatar.value) {
      toastStore.error('You do not have permission to update your profile photo.');
      input.value = '';
      return;
    }

    if (!ALLOWED_AVATAR_MIMES.has(file.type)) {
      toastStore.error('Please select a JPEG, PNG, or WebP image file.');
      input.value = '';
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      toastStore.error('Image is too large. Please select a file under 2 MB.');
      input.value = '';
      return;
    }

    updatingAvatar.value = true;
    try {
      const downloadUrl = await dataService.uploadProfilePicture(user.id, file);
      authStore.updateAvatarUrl(downloadUrl);
      const cached = staffStore.staffList.find((member) => member.id === user.id);
      if (cached) cached.avatarUrl = downloadUrl;
      toastStore.success('Profile photo updated.');
    } catch (err: unknown) {
      logger.error('Error uploading avatar:', err);
      toastStore.error('Failed to upload profile photo. Please try again.');
    } finally {
      updatingAvatar.value = false;
      input.value = '';
    }
  };

  return {
    currentUser,
    currentYear,
    loading,
    updatingAvatar,
    canEditAvatar,
    userTeam,
    userOffice,
    userRegion,
    hardware,
    thisWeekRange,
    nextWeekRange,
    thisWeekProjects,
    nextWeekProjects,
    thisWeekTotalHours,
    stats,
    upcomingLeave,
    getWeeklyHours,
    handleAvatarFileChange,
  };
};
