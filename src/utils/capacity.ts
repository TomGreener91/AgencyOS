import type { LeaveRequest, Staff, StaffHistory } from '@/types';
import { formatDateKey, getWorkingDaysCount, isWorkingDay, parseLocalDate } from '@/utils/date';

export interface StaffCapacityBreakdown {
  netCapacity: number;
  grossCapacity: number;
  leaveHours: number;
}

export interface StaffLeaveBreakdown {
  annual: number;
  sick: number;
  other: number;
  total: number;
}

const mergeDefinedHistory = (records: StaffHistory[]): StaffHistory | undefined => {
  if (records.length === 0) return undefined;

  const merged: StaffHistory = {
    id: records[records.length - 1].id,
    staffId: records[records.length - 1].staffId,
    effectiveDate: records[records.length - 1].effectiveDate,
  };

  for (const record of records) {
    merged.id = record.id;
    merged.staffId = record.staffId;
    merged.effectiveDate = record.effectiveDate;
    if (record.hourlyRate !== undefined && record.hourlyRate !== null) {
      merged.hourlyRate = record.hourlyRate;
    }
    if (record.weeklyCapacity !== undefined && record.weeklyCapacity !== null) {
      merged.weeklyCapacity = record.weeklyCapacity;
    }
    if (record.targetUtilization !== undefined && record.targetUtilization !== null) {
      merged.targetUtilization = record.targetUtilization;
    }
  }

  return merged;
};

/**
 * Aggregates delta staff history records effective on or before the target date without overwriting prior fields with null/undefined.
 */
export const getStaffHistoryForDate = (
  staffId: string,
  date: Date | string,
  history: StaffHistory[],
): StaffHistory | undefined => {
  const targetKey = typeof date === 'string' ? date.slice(0, 10) : formatDateKey(date);
  const applicable = history
    .filter((h) => h.staffId === staffId && h.effectiveDate.slice(0, 10) <= targetKey)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  return mergeDefinedHistory(applicable);
};

/**
 * Calculates approved leave hours grouped by leave category within an inclusive date window.
 */
export const getStaffLeaveHoursByType = (
  staffId: string,
  start: Date,
  end: Date,
  leaveRequests: LeaveRequest[],
  workingDays?: number[],
): StaffLeaveBreakdown => {
  let annual = 0;
  let sick = 0;
  let other = 0;

  const winStart = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0);
  const winEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 0, 0, 0, 0);

  for (const req of leaveRequests) {
    if (req.staffId !== staffId || req.status !== 'Approved') continue;

    const rStart = parseLocalDate(req.startDate);
    const rEnd = parseLocalDate(req.endDate);
    if (Number.isNaN(rStart.getTime()) || Number.isNaN(rEnd.getTime())) continue;

    const oStart = rStart < winStart ? winStart : rStart;
    const oEnd = rEnd > winEnd ? winEnd : rEnd;

    if (oStart <= oEnd) {
      const totalDays = getWorkingDaysCount(rStart, rEnd, workingDays);
      if (totalDays > 0) {
        const overlapDays = getWorkingDaysCount(oStart, oEnd, workingDays);
        const hours = (req.totalHours / totalDays) * overlapDays;
        if (req.leaveType === 'Annual') annual += hours;
        else if (req.leaveType === 'Sick') sick += hours;
        else other += hours;
      }
    }
  }

  return { annual, sick, other, total: annual + sick + other };
};

/**
 * Calculates total approved leave hours within an inclusive date window.
 */
export const getStaffLeaveHours = (
  staffId: string,
  start: Date,
  end: Date,
  leaveRequests: LeaveRequest[],
  workingDays?: number[],
): number => {
  return getStaffLeaveHoursByType(staffId, start, end, leaveRequests, workingDays).total;
};

/**
 * Calculates gross, leave, and net working hour capacity for a staff member across an inclusive window.
 */
export const getStaffNetCapacity = (
  staff: Staff,
  start: Date,
  end: Date,
  leaveRequests: LeaveRequest[],
  staffHistory: StaffHistory[],
): StaffCapacityBreakdown => {
  const empStart = parseLocalDate(staff.startDate);
  const empEnd = staff.endDate ? parseLocalDate(staff.endDate) : new Date(9999, 11, 31, 0, 0, 0, 0);

  const winStart = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0);
  const winEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 0, 0, 0, 0);

  const periodStart =
    !Number.isNaN(empStart.getTime()) && winStart < empStart ? empStart : winStart;
  const periodEnd = !Number.isNaN(empEnd.getTime()) && winEnd > empEnd ? empEnd : winEnd;

  if (periodStart > periodEnd) {
    return { netCapacity: 0, grossCapacity: 0, leaveHours: 0 };
  }

  const staffSortedHistory = staffHistory
    .filter((h) => h.staffId === staff.id)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  const staffWorkingDaysCount =
    staff.workingDays && staff.workingDays.length > 0 ? staff.workingDays.length : 5;

  let grossCapacity = 0;
  const current = new Date(periodStart);

  while (current <= periodEnd) {
    if (isWorkingDay(current, staff.workingDays)) {
      const dateKey = formatDateKey(current);
      const applicable = staffSortedHistory.filter((h) => h.effectiveDate.slice(0, 10) <= dateKey);
      const config = mergeDefinedHistory(applicable);
      const weeklyCapacity = config?.weeklyCapacity ?? 40;
      grossCapacity += weeklyCapacity / staffWorkingDaysCount;
    }
    current.setDate(current.getDate() + 1);
  }

  const leaveHours = getStaffLeaveHours(
    staff.id,
    periodStart,
    periodEnd,
    leaveRequests,
    staff.workingDays,
  );
  const netCapacity = Math.max(0, grossCapacity - leaveHours);

  return { netCapacity, grossCapacity, leaveHours };
};
