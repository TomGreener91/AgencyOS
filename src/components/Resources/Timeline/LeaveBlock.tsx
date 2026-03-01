import React from 'react';
import { Ban, Clock } from 'lucide-react';
import { LeaveRequest } from '../../../types';
import { ROW_HEIGHT } from './utils';

const getLeavePattern = (leave: LeaveRequest) => {
  if (leave.leaveType === 'Sick') {
     return 'bg-[repeating-linear-gradient(45deg,#fee2e2,#fee2e2_10px,#fecaca_10px,#fecaca_20px)] border-red-200 text-red-800';
  }
  if (leave.leaveType === 'Unpaid') {
     return 'bg-[repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6_10px,#e5e7eb_10px,#e5e7eb_20px)] border-gray-300 text-gray-600';
  }
  if (leave.leaveType === 'Bank Holiday') {
     return 'bg-indigo-100 border-indigo-200 text-indigo-800';
  }
  if (leave.status === 'Pending') {
     return 'bg-[repeating-linear-gradient(45deg,#fffbeb,#fffbeb_10px,#fde68a_10px,#fde68a_20px)] border-amber-200 text-amber-800';
  }
  if (leave.leaveType === 'Compassionate') {
     return 'bg-[repeating-linear-gradient(45deg,#f3e8ff,#f3e8ff_10px,#e9d5ff_10px,#e9d5ff_20px)] border-purple-200 text-purple-800';
  }
  return 'bg-[repeating-linear-gradient(45deg,#ecfdf5,#ecfdf5_10px,#d1fae5_10px,#d1fae5_20px)] border-emerald-200 text-emerald-800';
};

interface LeaveBlockProps {
  leave: LeaveRequest;
  stackIndex: number;
  cellWidth: number;
  daysInPeriod: number;
  periodStart: Date;
}

export const LeaveBlock: React.FC<LeaveBlockProps> = ({ leave, stackIndex, cellWidth, daysInPeriod, periodStart }) => {
  const startDate = new Date(leave.startDate + 'T00:00:00');
  const endDate = new Date(leave.endDate + 'T00:00:00');
  
  const msPerDay = 1000 * 60 * 60 * 24;
  const pxPerDay = cellWidth / daysInPeriod;
  const periodStartMs = periodStart.getTime();
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  const relativeStartMs = Math.max(startMs, periodStartMs);
  const startOffsetDays = (relativeStartMs - periodStartMs) / msPerDay;
  const leftPx = Math.floor(startOffsetDays * pxPerDay) + 2;

  const durationMs = endMs - relativeStartMs;
  const durationDays = Math.ceil(durationMs / msPerDay) + 1;
  const widthPx = Math.max(durationDays * pxPerDay - 4, 10);

  const isLeftClipped = startMs < periodStartMs;
  const isRightClipped = endMs > (periodStartMs + daysInPeriod * msPerDay);
  
  const clipClass = `
    ${isLeftClipped ? 'rounded-l-none border-l-0' : 'rounded-l-lg'} 
    ${isRightClipped ? 'rounded-r-none border-r-0' : 'rounded-r-lg'}
  `;
  
  const patternClass = getLeavePattern(leave);

  return (
    <div
      style={{
        width: `${widthPx}px`,
        height: `${ROW_HEIGHT - 8}px`,
        position: 'absolute',
        top: `${stackIndex * ROW_HEIGHT + 4}px`,
        left: `${leftPx}px`,
        zIndex: 5,
      }}
      className={`border flex flex-col justify-center px-2 text-xs overflow-hidden shadow-sm transition-all ${clipClass} ${patternClass}`}
      title={`${leave.leaveType} Leave (${leave.status})`}
    >
      <div className="font-bold truncate flex items-center gap-1">
         <Ban className="w-3 h-3 shrink-0" />
         <span className="truncate">{leave.leaveType}</span>
         {leave.status === 'Pending' && <Clock className="w-3 h-3 ml-1 opacity-50 shrink-0" />}
      </div>
    </div>
  );
};
