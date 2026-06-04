import React from 'react';
import { Allocation, Project, StaffHistory } from '../../../types';

export const ROW_HEIGHT = 48;

// Helper to aggregate staff history up to a specific date (handling deltas)
export const getStaffHistoryForDate = (staffId: string, date: Date, history: StaffHistory[]): StaffHistory | undefined => {
    const applicable = history
        .filter(h => h.staffId === staffId && new Date(h.effectiveDate) <= date)
        .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
    
    if (applicable.length === 0) return undefined;

    return applicable.reduce((acc, curr) => ({
        ...acc,
        ...curr
    }), {} as StaffHistory);
};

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

export const addMonths = (date: Date, months: number) => {
  const n = new Date(date);
  n.setMonth(n.getMonth() + months);
  n.setDate(1); 
  return n;
};

export const formatDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getWeekNumber = (d: Date) => {
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay()||7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(),0,1));
  return Math.ceil(( ( (d.getTime() - yearStart.getTime()) / 86400000) + 1)/7);
};

export const isWorkingDay = (date: Date, workingDays: number[]): boolean => {
  const jsDay = date.getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay;
  if (!Array.isArray(workingDays)) return isoDay >= 1 && isoDay <= 5; // Fallback to Mon-Fri
  // Ensure we are calling includes on an array. Some legacy data might have it as a non-array.
  try {
    return workingDays.includes(isoDay);
  } catch (e) {
    console.error("WorkingDays is not an array:", workingDays);
    return isoDay >= 1 && isoDay <= 5;
  }
};

export const getWorkingDaysCount = (start: Date, end: Date, workingDays: number[]): number => {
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

export const getPeriodStart = (date: Date, granularity: 'day' | 'week' | 'month') => {
  const d = new Date(date);
  if (granularity === 'day') {
    d.setHours(0, 0, 0, 0);
    return d;
  }
  if (granularity === 'week') {
    return getMonday(d);
  }
  // month
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const getAllocationColor = (alloc: Allocation, project: Project | undefined, mode: 'project' | 'status' | 'billable'): { className?: string, style?: React.CSSProperties } => {
  if (mode === 'status') {
    return {
      className: alloc.status === 'Confirmed' 
        ? 'bg-emerald-500 border-emerald-600 text-white' 
        : 'bg-amber-400 border-amber-500 text-amber-900'
    };
  }
  if (mode === 'billable') {
    return {
      className: alloc.billableType === 'Productive' 
        ? 'bg-blue-500 border-blue-600 text-white' 
        : 'bg-slate-400 border-slate-500 text-white'
    };
  }
  if (!project) return { className: 'bg-gray-500 border-gray-600 text-white' };
  
  if (project.color) {
      return {
          className: 'text-white border-transparent shadow-sm',
          style: { backgroundColor: project.color }
      };
  }

  const hash = project.name.split('').reduce((acc, char) => char.charCodeAt(0) + acc, 0);
  const colors = [
    'bg-blue-500 border-blue-600 text-white', 
    'bg-indigo-500 border-indigo-600 text-white', 
    'bg-cyan-600 border-cyan-700 text-white', 
    'bg-rose-500 border-rose-600 text-white', 
    'bg-violet-500 border-violet-600 text-white',
    'bg-fuchsia-600 border-fuchsia-700 text-white'
  ];
  return { className: colors[hash % colors.length] };
};

export const calculateStackingLayout = (items: any[]) => {
  const sorted = [...items].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return (b.end - b.start) - (a.end - a.start);
  });
  const layout = new Map<string, number>();
  sorted.forEach(item => {
    let stackIndex = 0;
    while (true) {
      const collision = sorted.some(other => {
        if (!layout.has(other.id)) return false;
        if (layout.get(other.id) !== stackIndex) return false;
        return item.start < other.end && item.end > other.start;
      });
      if (!collision) {
        layout.set(item.id, stackIndex);
        break;
      }
      stackIndex++;
    }
  });
  return layout;
};
