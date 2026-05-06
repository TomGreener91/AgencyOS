
import { LeaveRequest, Staff, StaffHistory } from '../types';

export const getMonday = (d: Date) => {
  d = new Date(d);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const mon = new Date(d.setDate(diff));
  mon.setHours(0, 0, 0, 0);
  return mon;
};

export const addDays = (date: Date, days: number) => {
  const n = new Date(date);
  n.setDate(n.getDate() + days);
  return n;
};

export const formatDateKey = (date: Date) => date.toISOString().split('T')[0];

export const getWeekNumber = (d: Date) => {
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay()||7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(),0,1));
  return Math.ceil(( ( (d.getTime() - yearStart.getTime()) / 86400000) + 1)/7);
};

export const isWorkingDay = (date: Date, workingDays?: number[]): boolean => {
  const day = date.getDay();
  const isoDay = day === 0 ? 7 : day;
  if (!workingDays || !Array.isArray(workingDays)) {
    return day !== 0 && day !== 6;
  }
  return workingDays.includes(isoDay);
};

export const getWorkingDaysCount = (start: Date, end: Date, workingDays?: number[]): number => {
  let count = 0;
  let current = new Date(start);
  current.setHours(0,0,0,0);
  const targetEnd = new Date(end);
  targetEnd.setHours(23,59,59,999);
  while (current <= targetEnd) {
    if (isWorkingDay(current, workingDays)) count++;
    current.setDate(current.getDate() + 1);
  }
  return count;
};

// Calculates the net working hours capacity for a specific staff member in a specific period
// respecting their employment Start and End dates.
export const getStaffNetCapacity = (
    staff: Staff, 
    start: Date, 
    end: Date, 
    leaveRequests: LeaveRequest[],
    staffHistory: StaffHistory[]
): { netCapacity: number, grossCapacity: number, leaveHours: number } => {
    
    // 1. Determine Effective Window (Intersection of Report Period and Employment Period)
    const empStart = new Date(staff.startDate);
    const empEnd = staff.endDate ? new Date(staff.endDate) : new Date('9999-12-31');
    empEnd.setHours(23,59,59,999);

    const periodStart = start < empStart ? empStart : start;
    const periodEnd = end > empEnd ? empEnd : end;

    if (periodStart > periodEnd) {
        return { netCapacity: 0, grossCapacity: 0, leaveHours: 0 };
    }

    // 2. Get Config (Capacity per week)
    const hist = staffHistory.filter(h => h.staffId === staff.id).sort((a,b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime());
    const config = hist.find(h => new Date(h.effectiveDate) <= periodStart) || hist[hist.length - 1];
    const weeklyCapacity = config ? config.weeklyCapacity : 40;
    
    // Use actual working days for daily capacity if possible, else default to 5
    const staffWorkingDaysCount = (staff.workingDays && staff.workingDays.length > 0) ? staff.workingDays.length : 5;
    const dailyCapacity = weeklyCapacity / staffWorkingDaysCount;

    // 3. Calculate Gross Capacity (Working Days in Window * Daily Cap)
    const workingDays = getWorkingDaysCount(periodStart, periodEnd, staff.workingDays);
    const grossCapacity = workingDays * dailyCapacity;

    // 4. Calculate Leave in Window
    const leaveHours = getStaffLeaveHours(staff.id, periodStart, periodEnd, leaveRequests, staff.workingDays);

    // 5. Net
    const netCapacity = Math.max(0, grossCapacity - leaveHours);

    return { netCapacity, grossCapacity, leaveHours };
};

export const getStaffLeaveHours = (staffId: string, start: Date, end: Date, leaveRequests: LeaveRequest[], workingDays?: number[]) => {
    let hours = 0;
    leaveRequests.filter(r => r.staffId === staffId && r.status === 'Approved').forEach(req => {
        const rStart = new Date(req.startDate);
        const rEnd = new Date(req.endDate);
        rEnd.setHours(23,59,59,999);
        
        const oStart = rStart < start ? start : rStart;
        const oEnd = rEnd > end ? end : rEnd;
        
        if (oStart <= oEnd) {
            const overlapDays = getWorkingDaysCount(oStart, oEnd, workingDays);
            const totalDays = getWorkingDaysCount(rStart, rEnd, workingDays);
            if (totalDays > 0) {
                hours += (req.totalHours / totalDays) * overlapDays;
            }
        }
    });
    return hours;
};

export const getStaffLeaveHoursByType = (staffId: string, start: Date, end: Date, leaveRequests: LeaveRequest[], workingDays?: number[]) => {
    let annual = 0;
    let sick = 0;
    let other = 0;

    leaveRequests.filter(r => r.staffId === staffId && r.status === 'Approved').forEach(req => {
        const rStart = new Date(req.startDate);
        const rEnd = new Date(req.endDate);
        rEnd.setHours(23,59,59,999);
        
        const oStart = rStart < start ? start : rStart;
        const oEnd = rEnd > end ? end : rEnd;
        
        if (oStart <= oEnd) {
            const overlapDays = getWorkingDaysCount(oStart, oEnd, workingDays);
            const totalDays = getWorkingDaysCount(rStart, rEnd, workingDays);
            if (totalDays > 0) {
                const hours = (req.totalHours / totalDays) * overlapDays;
                if (req.leaveType === 'Annual') annual += hours;
                else if (req.leaveType === 'Sick') sick += hours;
                else other += hours;
            }
        }
    });
    return { annual, sick, other, total: annual + sick + other };
};
