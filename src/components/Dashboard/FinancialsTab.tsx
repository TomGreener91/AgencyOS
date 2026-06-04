
import React, { useMemo } from 'react';
import { Card } from '../Shared/UI/Card';
import { Project, Allocation, Staff, StaffHistory, LeaveRequest } from '../../types';
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar } from 'recharts';
import { getMonday, addDays, getWeekNumber, getWorkingDaysCount, formatDateKey, getStaffNetCapacity, getStaffHistoryForDate, isWorkingDay } from '../../utils/dashboardUtils';
import { dataService } from '../../services/dataService';

interface FinancialsTabProps {
  allocations: Allocation[];
  projects: Project[];
  staff: Staff[];
  staffHistory: StaffHistory[];
  startDate: string;
  endDate: string;
  viewMode: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
}

export const FinancialsTab: React.FC<FinancialsTabProps> = ({ allocations, projects, staff, staffHistory, startDate, endDate, viewMode }) => {
  const [leaveRequests, setLeaveRequests] = React.useState<LeaveRequest[]>([]);

  // Fetch leave requests for capacity calculation
  React.useEffect(() => {
      dataService.getLeaveRequests().then(setLeaveRequests);
  }, []);
  
  const revenueData = useMemo(() => {
    // 1. Generate Buckets
    const buckets: any[] = [];
    let current = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const advance = (date: Date) => {
        const next = new Date(date);
        switch(viewMode) {
            case 'weekly': next.setDate(next.getDate() + 7); break;
            case 'monthly': next.setMonth(next.getMonth() + 1); break;
            case 'quarterly': next.setMonth(next.getMonth() + 3); break;
            case 'yearly': next.setFullYear(next.getFullYear() + 1); break;
        }
        return next;
    };

    const getLabel = (date: Date) => {
        const shortYear = date.getFullYear().toString().slice(-2);
        switch(viewMode) {
            case 'weekly': return `Week ${getWeekNumber(date)}`;
            case 'monthly': return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
            case 'quarterly': return `Q${Math.floor(date.getMonth()/3) + 1} ${date.getFullYear()}`;
            case 'yearly': return date.getFullYear().toString();
        }
    };
    
    const getSubLabel = (date: Date) => {
        switch(viewMode) {
            case 'weekly': return date.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
            case 'monthly': return date.toLocaleDateString('en-GB', { month: 'short' });
            case 'quarterly': return `Q${Math.floor(date.getMonth()/3) + 1}`;
            case 'yearly': return date.getFullYear().toString();
        }
    };

    if (viewMode === 'weekly') {
        current = getMonday(current);
    }
    
    while (current <= end) {
        const bucketEnd = new Date(advance(current));
        bucketEnd.setMilliseconds(-1);
        const effectiveEnd = bucketEnd > end ? end : bucketEnd;

        buckets.push({
            start: new Date(current),
            end: new Date(effectiveEnd),
            label: getLabel(current),
            subLabel: getSubLabel(current),
            key: formatDateKey(current)
        });
        current = advance(current);
    }

    // 2. Iterate Buckets and Calculate
    return buckets.map(bucket => {
        let totalRevenue = 0;
        let totalBillableHours = 0;
        let totalNetCapacity = 0;

        // Calculate Capacity for this bucket
        staff.forEach(s => {
            const { netCapacity } = getStaffNetCapacity(s, bucket.start, bucket.end, leaveRequests, staffHistory);
            totalNetCapacity += netCapacity;
        });

        allocations.forEach(alloc => {
            if (alloc.billableType === 'Investment') return; 

            const aStart = new Date(alloc.startDate);
            const aEnd = new Date(alloc.endDate);
            // Intersection
            const overlapStart = aStart < bucket.start ? bucket.start : aStart;
            const overlapEnd = aEnd > bucket.end ? bucket.end : aEnd;

            if (overlapStart <= overlapEnd) {
                const staffMember = staff.find(s => s.id === alloc.staffId);
                const workingDays = staffMember?.workingDays || [1,2,3,4,5];

                const daysInOverlap = getWorkingDaysCount(overlapStart, overlapEnd, workingDays as number[]); 
                const totalAllocDays = getWorkingDaysCount(aStart, aEnd, workingDays as number[]); 

                if (daysInOverlap > 0 && totalAllocDays > 0) {
                    const hoursInBucket = (alloc.hours / totalAllocDays) * daysInOverlap;
                    totalBillableHours += hoursInBucket;
                    
                    const project = projects.find(p => p.id === alloc.projectId);
                    const uplift = project?.defaultUpliftMultiplier || 1.6;
                    
                    // Daily calculation to ensure rate changes within the bucket are captured
                    let bucketAllocRevenue = 0;
                    let currDay = new Date(overlapStart);
                    currDay.setHours(0,0,0,0);
                    const overEnd = new Date(overlapEnd);
                    overEnd.setHours(23,59,59,999);

                    const dailyAllocHours = (alloc.hours / totalAllocDays);

                    while (currDay <= overEnd) {
                        if (isWorkingDay(currDay, workingDays as number[])) {
                            const config = getStaffHistoryForDate(alloc.staffId, currDay, staffHistory);
                            const costRate = config ? (config.hourlyRate || 0) : 0;
                            bucketAllocRevenue += dailyAllocHours * (costRate * uplift);
                        }
                        currDay.setDate(currDay.getDate() + 1);
                    }
                    
                    totalRevenue += bucketAllocRevenue;
                }
            }
        });

        const productivity = totalNetCapacity > 0 ? (totalBillableHours / totalNetCapacity) * 100 : 0;

        return { 
            ...bucket, 
            revenue: Math.round(totalRevenue),
            productivity: Math.round(productivity)
        };
    });
  }, [allocations, projects, staff, staffHistory, startDate, endDate, leaveRequests, viewMode]);

  const viewModeLabel = viewMode.charAt(0).toUpperCase() + viewMode.slice(1);

  return (
    <div className="space-y-6">
        <Card title={`${viewModeLabel} Revenue Forecast`} description="Projected revenue based on resource allocations (Hours x Rate x Uplift)">
            <div className="h-80 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="subLabel" tick={{fontSize: 12}} />
                        <YAxis tickFormatter={(value) => `£${(value/1000).toFixed(0)}k`} />
                        <Tooltip formatter={(value) => `£${Number(value)?.toLocaleString() || '0'}`} />
                        <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Revenue" />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </Card>

        <Card title={`Detailed ${viewModeLabel} Revenue Breakdown`}>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm text-left">
                    <thead className="bg-gray-50 text-gray-500 font-medium">
                        <tr>
                            <th className="px-4 py-3">Period</th>
                            <th className="px-4 py-3 text-right">Total Revenue</th>
                            <th className="px-4 py-3 text-right">Productivity %</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {revenueData.map((bucket) => (
                            <tr key={bucket.key} className="hover:bg-gray-50">
                                <td className="px-4 py-4 align-top">
                                    <div className="font-bold text-gray-900">{bucket.label}</div>
                                    <div className="text-xs text-gray-500">{bucket.start.toLocaleDateString()} - {Math.min(bucket.end.getTime(), new Date(endDate).getTime()) < bucket.end.getTime() ? new Date(endDate).toLocaleDateString() : bucket.end.toLocaleDateString()}</div>
                                </td>
                                <td className="px-4 py-4 text-right font-mono font-bold text-green-700 align-top">
                                    £{bucket.revenue?.toLocaleString() || '0'}
                                </td>
                                <td className="px-4 py-4 text-right align-top">
                                    <div className="flex items-center justify-end gap-2">
                                        <div className="w-24 bg-gray-200 rounded-full h-2 overflow-hidden">
                                            <div 
                                                className={`h-full rounded-full ${bucket.productivity > 80 ? 'bg-green-500' : bucket.productivity > 60 ? 'bg-blue-500' : 'bg-amber-500'}`} 
                                                style={{ width: `${Math.min(bucket.productivity, 100)}%` }}
                                            />
                                        </div>
                                        <span className="font-bold text-gray-700 text-xs w-8">{bucket.productivity}%</span>
                                    </div>
                                    <div className="text-[10px] text-gray-400 mt-1">
                                        Of available capacity
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    </div>
  );
};
