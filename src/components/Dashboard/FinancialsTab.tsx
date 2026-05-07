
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
}

export const FinancialsTab: React.FC<FinancialsTabProps> = ({ allocations, projects, staff, staffHistory, startDate, endDate }) => {
  const [leaveRequests, setLeaveRequests] = React.useState<LeaveRequest[]>([]);

  // Fetch leave requests for capacity calculation
  React.useEffect(() => {
      dataService.getLeaveRequests().then(setLeaveRequests);
  }, []);
  
  const weeklyRevenueData = useMemo(() => {
    // 1. Generate Weeks
    const weeks: any[] = [];
    let current = getMonday(new Date(startDate));
    const end = new Date(endDate);
    
    while (current <= end) {
        const weekEnd = addDays(current, 6);
        weeks.push({
            start: new Date(current),
            end: new Date(weekEnd),
            label: `Week ${getWeekNumber(current)}`,
            subLabel: current.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            key: formatDateKey(current)
        });
        current = addDays(current, 7);
    }

    // 2. Iterate Weeks and Calculate
    return weeks.map(week => {
        let totalRevenue = 0;
        let totalBillableHours = 0;
        let totalNetCapacity = 0;

        // Calculate Capacity for this week
        staff.forEach(s => {
            const { netCapacity } = getStaffNetCapacity(s, week.start, week.end, leaveRequests, staffHistory);
            totalNetCapacity += netCapacity;
        });

        allocations.forEach(alloc => {
            if (alloc.billableType === 'Investment') return; 

            const aStart = new Date(alloc.startDate);
            const aEnd = new Date(alloc.endDate);
            // Intersection
            const overlapStart = aStart < week.start ? week.start : aStart;
            const overlapEnd = aEnd > week.end ? week.end : aEnd;

            if (overlapStart <= overlapEnd) {
                const staffMember = staff.find(s => s.id === alloc.staffId);
                const workingDays = staffMember?.workingDays || [1,2,3,4,5];

                const daysInOverlap = getWorkingDaysCount(overlapStart, overlapEnd, workingDays as number[]); 
                const totalAllocDays = getWorkingDaysCount(aStart, aEnd, workingDays as number[]); 

                if (daysInOverlap > 0 && totalAllocDays > 0) {
                    const hoursInWeek = (alloc.hours / totalAllocDays) * daysInOverlap;
                    totalBillableHours += hoursInWeek;
                    
                    const project = projects.find(p => p.id === alloc.projectId);
                    const uplift = project?.defaultUpliftMultiplier || 1.6;
                    
                    // Daily calculation to ensure rate changes within the week are captured
                    let weekAllocRevenue = 0;
                    let currDay = new Date(overlapStart);
                    currDay.setHours(0,0,0,0);
                    const overEnd = new Date(overlapEnd);
                    overEnd.setHours(23,59,59,999);

                    const dailyAllocHours = (alloc.hours / totalAllocDays);

                    while (currDay <= overEnd) {
                        if (isWorkingDay(currDay, workingDays as number[])) {
                            const config = getStaffHistoryForDate(alloc.staffId, currDay, staffHistory);
                            const costRate = config ? (config.hourlyRate || 0) : 0;
                            weekAllocRevenue += dailyAllocHours * (costRate * uplift);
                        }
                        currDay.setDate(currDay.getDate() + 1);
                    }
                    
                    totalRevenue += weekAllocRevenue;
                }
            }
        });

        const productivity = totalNetCapacity > 0 ? (totalBillableHours / totalNetCapacity) * 100 : 0;

        return { 
            ...week, 
            revenue: Math.round(totalRevenue),
            productivity: Math.round(productivity)
        };
    });
  }, [allocations, projects, staff, staffHistory, startDate, endDate, leaveRequests]);

  return (
    <div className="space-y-6">
        <Card title="Weekly Revenue Forecast" description="Projected revenue based on resource allocations (Hours x Rate x Uplift)">
            <div className="h-80 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyRevenueData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="subLabel" tick={{fontSize: 12}} />
                        <YAxis tickFormatter={(value) => `£${(value/1000).toFixed(0)}k`} />
                        <Tooltip formatter={(value) => `£${Number(value)?.toLocaleString() || '0'}`} />
                        <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Revenue" />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </Card>

        <Card title="Detailed Weekly Revenue Breakdown">
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm text-left">
                    <thead className="bg-gray-50 text-gray-500 font-medium">
                        <tr>
                            <th className="px-4 py-3">Week Commencing</th>
                            <th className="px-4 py-3 text-right">Total Revenue</th>
                            <th className="px-4 py-3 text-right">Productivity %</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {weeklyRevenueData.map((week) => (
                            <tr key={week.key} className="hover:bg-gray-50">
                                <td className="px-4 py-4 align-top">
                                    <div className="font-bold text-gray-900">{week.label}</div>
                                    <div className="text-xs text-gray-500">{week.subLabel}</div>
                                </td>
                                <td className="px-4 py-4 text-right font-mono font-bold text-green-700 align-top">
                                    £{week.revenue?.toLocaleString() || '0'}
                                </td>
                                <td className="px-4 py-4 text-right align-top">
                                    <div className="flex items-center justify-end gap-2">
                                        <div className="w-24 bg-gray-200 rounded-full h-2 overflow-hidden">
                                            <div 
                                                className={`h-full rounded-full ${week.productivity > 80 ? 'bg-green-500' : week.productivity > 60 ? 'bg-blue-500' : 'bg-amber-500'}`} 
                                                style={{ width: `${Math.min(week.productivity, 100)}%` }}
                                            />
                                        </div>
                                        <span className="font-bold text-gray-700 text-xs w-8">{week.productivity}%</span>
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
