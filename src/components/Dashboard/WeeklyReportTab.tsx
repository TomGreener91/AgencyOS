
import React, { useMemo, useState } from 'react';
import { Card } from '../Shared/UI/Card';
import { PerformanceTable } from './PerformanceTable';
import { Project, Allocation, Team, Staff, StaffHistory, LeaveRequest, Region, Office } from '../../types';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar, Cell, Legend } from 'recharts';
import { getMonday, addDays, getWeekNumber, getWorkingDaysCount, formatDateKey, getStaffNetCapacity, getStaffHistoryForDate, isWorkingDay } from '../../utils/dashboardUtils';

interface WeeklyReportTabProps {
  allocations: Allocation[];
  projects: Project[];
  staff: Staff[];
  staffHistory: StaffHistory[];
  teams: Team[];
  leaveRequests: LeaveRequest[];
  regions: Region[];
  offices: Office[];
  selectedReportWeek: Date;
}

export const WeeklyReportTab: React.FC<WeeklyReportTabProps> = ({ allocations, projects, staff, staffHistory, teams, leaveRequests, regions, offices, selectedReportWeek }) => {

  const weeklyReportStats = useMemo(() => {
    const reportStart = new Date(selectedReportWeek);
    reportStart.setHours(0,0,0,0);
    const reportEnd = new Date(reportStart);
    reportEnd.setDate(reportEnd.getDate() + 6);
    reportEnd.setHours(23,59,59,999);

    let totalRevenue = 0;
    let totalCost = 0;
    let totalBillableHours = 0;
    let totalCapacityHours = 0;

    const teamStats: Record<string, { id: string, name: string, revenue: number, cost: number, billableHours: number, confirmedHours: number, provisionalHours: number, nonBillableHours: number, capacity: number }> = {};
    const officeStats: Record<string, { id: string, name: string, region: string, regionId: string, revenue: number, capacity: number, billableHours: number }> = {};
    
    teams.forEach(t => {
       teamStats[t.id] = { id: t.id, name: t.name, revenue: 0, cost: 0, billableHours: 0, confirmedHours: 0, provisionalHours: 0, nonBillableHours: 0, capacity: 0 };
    });

    offices.forEach(o => {
        const region = regions.find(r => r.id === o.regionId);
        const regionName = region?.name || 'Unknown';
        officeStats[o.id] = { id: o.id, name: o.name, region: regionName, regionId: o.regionId, revenue: 0, capacity: 0, billableHours: 0 };
    });

    staff.forEach(s => {
        const { netCapacity } = getStaffNetCapacity(s, reportStart, reportEnd, leaveRequests, staffHistory);
        
        totalCapacityHours += netCapacity;

        if (teamStats[s.teamId]) teamStats[s.teamId].capacity += netCapacity;
        if (officeStats[s.officeId]) officeStats[s.officeId].capacity += netCapacity;
    });

    allocations.forEach(alloc => {
        const aStart = new Date(alloc.startDate);
        const aEnd = new Date(alloc.endDate);
        aEnd.setHours(23, 59, 59, 999);

        const overlapStart = aStart < reportStart ? reportStart : aStart;
        const overlapEnd = aEnd > reportEnd ? reportEnd : aEnd;

        if (overlapStart <= overlapEnd) {
            const staffMember = staff.find(s => s.id === alloc.staffId);
            if (!staffMember) return;
            const workingDays = staffMember.workingDays || [1,2,3,4,5];

            const daysInOverlap = getWorkingDaysCount(overlapStart, overlapEnd, workingDays as number[]); 
            const totalAllocDays = getWorkingDaysCount(aStart, aEnd, workingDays as number[]); 

            if (daysInOverlap > 0 && totalAllocDays > 0) {
                const hoursInWeek = (alloc.hours / totalAllocDays) * daysInOverlap;
                
                const teamId = staffMember.teamId;
                const officeId = staffMember.officeId;

                const project = projects.find(p => p.id === alloc.projectId);
                const uplift = project?.defaultUpliftMultiplier || 1.6;
                
                // Detailed daily calculation for specific accuracy
                let periodCost = 0;
                let periodRevenue = 0;
                const dailyAllocHours = (alloc.hours / totalAllocDays);

                let calcCursor = new Date(overlapStart);
                calcCursor.setHours(0,0,0,0);
                const calcEnd = new Date(overlapEnd);
                calcEnd.setHours(23,59,59,999);

                while (calcCursor <= calcEnd) {
                    if (isWorkingDay(calcCursor, workingDays as number[])) {
                        const config = getStaffHistoryForDate(alloc.staffId, calcCursor, staffHistory);
                        const costRate = config ? (config.hourlyRate || 0) : 0;
                        
                        const dayCost = dailyAllocHours * costRate;
                        const dayRevenue = alloc.billableType === 'Productive' ? dailyAllocHours * (costRate * uplift) : 0;
                        
                        periodCost += dayCost;
                        periodRevenue += dayRevenue;
                    }
                    calcCursor.setDate(calcCursor.getDate() + 1);
                }

                if (teamStats[teamId]) {
                    teamStats[teamId].cost += periodCost;
                    teamStats[teamId].revenue += periodRevenue;
                    if (alloc.status === 'Confirmed') teamStats[teamId].confirmedHours += hoursInWeek;
                    else teamStats[teamId].provisionalHours += hoursInWeek;
                    
                    if (alloc.billableType === 'Productive') {
                        teamStats[teamId].billableHours += hoursInWeek;
                    }
                    else {
                        teamStats[teamId].nonBillableHours += hoursInWeek;
                    }
                }

                if (officeStats[officeId]) {
                    officeStats[officeId].revenue += periodRevenue;
                    if (alloc.billableType === 'Productive') officeStats[officeId].billableHours += hoursInWeek;
                }

                totalCost += periodCost;
                totalRevenue += periodRevenue;
                if (alloc.billableType === 'Productive') totalBillableHours += hoursInWeek;
            }
        }
    });

    const regionStatsMap: Record<string, { id: string, name: string, revenue: number, capacity: number, billableHours: number }> = {};
    regions.forEach(r => {
        regionStatsMap[r.id] = { id: r.id, name: r.name, revenue: 0, capacity: 0, billableHours: 0 };
    });

    Object.values(officeStats).forEach(off => {
        if (regionStatsMap[off.regionId]) {
            regionStatsMap[off.regionId].revenue += off.revenue;
            regionStatsMap[off.regionId].capacity += off.capacity;
            regionStatsMap[off.regionId].billableHours += off.billableHours;
        }
    });

    let annualLeave = 0;
    let sickLeave = 0;
    let otherLeave = 0;

    leaveRequests.forEach(req => {
        if (req.status !== 'Approved') return;
        const lStart = new Date(req.startDate);
        const lEnd = new Date(req.endDate);
        lEnd.setHours(23,59,59,999);

        const overlapStart = lStart < reportStart ? reportStart : lStart;
        const overlapEnd = lEnd > reportEnd ? reportEnd : lEnd;

        if (overlapStart <= overlapEnd) {
            const staffMember = staff.find(s => s.id === req.staffId);
            const workingDays = staffMember?.workingDays || [1,2,3,4,5];
            const days = getWorkingDaysCount(overlapStart, overlapEnd, workingDays as number[]);
            if (req.leaveType === 'Annual') annualLeave += days;
            else if (req.leaveType === 'Sick') sickLeave += days;
            else otherLeave += days;
        }
    });

    const effectiveMultiplier = totalCost > 0 ? (totalRevenue / totalCost) : 0;

    return {
        weekLabel: `Week ${getWeekNumber(reportStart)}`,
        dateRange: `${reportStart.toLocaleDateString()} - ${reportEnd.toLocaleDateString()}`,
        totalRevenue,
        totalCost,
        margin: totalRevenue - totalCost,
        effectiveMultiplier,
        totalBillableHours,
        totalCapacityHours,
        globalUtilization: totalCapacityHours > 0 ? (totalBillableHours / totalCapacityHours) * 100 : 0,
        teamStats: Object.values(teamStats),
        officeStats: Object.values(officeStats).sort((a,b) => a.region.localeCompare(b.region)),
        regionStats: Object.values(regionStatsMap),
        leave: { annual: annualLeave, sick: sickLeave, other: otherLeave, total: annualLeave + sickLeave + otherLeave }
    };

  }, [selectedReportWeek, allocations, projects, staff, staffHistory, teams, leaveRequests, offices, regions]);

  return (
    <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-4 border-l-4 border-l-blue-600 flex flex-col justify-center">
                <div className="text-xs text-gray-500 font-bold uppercase mb-1">Total Revenue</div>
                <div className="text-2xl font-bold text-gray-900">£{weeklyReportStats.totalRevenue?.toLocaleString() || '0'}</div>
                <div className="text-xs text-gray-400 mt-1">Billable Output</div>
            </Card>
            <Card className="p-4 border-l-4 border-l-purple-600 flex flex-col justify-center">
                <div className="text-xs text-gray-500 font-bold uppercase mb-1">Utilization</div>
                <div className="text-2xl font-bold text-purple-700">{weeklyReportStats.globalUtilization.toFixed(1)}%</div>
                <div className="text-xs text-gray-400 mt-1">{weeklyReportStats.totalBillableHours.toFixed(0)} / {weeklyReportStats.totalCapacityHours.toFixed(0)} Hours</div>
            </Card>
        </div>

        <Card title="Team Utilization Overview" className="mb-6">
            <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                        data={weeklyReportStats.teamStats.map(t => ({
                            name: t.name,
                            confirmedUtilization: t.capacity > 0 ? Math.round((t.confirmedHours / t.capacity) * 100) : 0,
                            tentativeUtilization: t.capacity > 0 ? Math.round((t.provisionalHours / t.capacity) * 100) : 0
                        }))} 
                        margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{fontSize: 12}} />
                        <YAxis unit="%" tick={{fontSize: 12}} domain={[0, 100]} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="confirmedUtilization" stackId="a" fill="#10b981" name="Confirmed" />
                        <Bar dataKey="tentativeUtilization" stackId="a" fill="#f59e0b" name="Tentative" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card title="Leave & Absence" className="xl:col-span-1">
                <div className="space-y-4">
                    <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                        <span className="font-medium text-gray-700">Total Leave Days</span>
                        <span className="font-bold text-xl">{weeklyReportStats.leave.total}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <div className="text-center p-2 border border-gray-100 rounded bg-blue-50/50">
                            <div className="text-xs text-gray-500 uppercase">Annual</div>
                            <div className="font-bold text-blue-700">{weeklyReportStats.leave.annual}</div>
                        </div>
                        <div className="text-center p-2 border border-gray-100 rounded bg-red-50/50">
                            <div className="text-xs text-gray-500 uppercase">Sick</div>
                            <div className="font-bold text-red-700">{weeklyReportStats.leave.sick}</div>
                        </div>
                        <div className="text-center p-2 border border-gray-100 rounded bg-slate-50/50">
                            <div className="text-xs text-gray-500 uppercase">Other</div>
                            <div className="font-bold text-slate-700">{weeklyReportStats.leave.other}</div>
                        </div>
                    </div>
                </div>
            </Card>

            <div className="xl:col-span-2">
                <PerformanceTable
                    title="Region Utilisation"
                    headers={[{ label: 'Region' }, { label: 'Revenue', align: 'right' }, { label: 'Billable Hrs', align: 'right' }, { label: 'Utilization', align: 'right' }]}
                    rows={weeklyReportStats.regionStats.map(reg => ({
                        id: reg.id,
                        label: reg.name,
                        metrics: [{ value: `£${reg.revenue?.toLocaleString() || '0'}`, className: 'font-medium' }, { value: reg.billableHours.toFixed(1) }],
                        utilization: { value: reg.capacity > 0 ? (reg.billableHours / reg.capacity) * 100 : 0 }
                    }))}
                    emptyMessage="No region data available."
                />
            </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <PerformanceTable
                title="Office Utilisation"
                headers={[{ label: 'Location' }, { label: 'Region', align: 'left' }, { label: 'Revenue', align: 'right' }, { label: 'Util %', align: 'right' }]}
                rows={weeklyReportStats.officeStats.map(office => ({
                    id: office.id,
                    label: office.name,
                    icon: <MapPin className="w-4 h-4" />,
                    metrics: [{ value: office.region, align: 'left', className: 'text-gray-500' }, { value: `£${office.revenue?.toLocaleString() || '0'}`, className: 'font-medium' }],
                    utilization: { value: office.capacity > 0 ? (office.billableHours / office.capacity) * 100 : 0 }
                }))}
                emptyMessage="No office data available."
            />

            <PerformanceTable
                title="Team Productivity"
                headers={[{ label: 'Team' }, { label: 'Revenue', align: 'right' }, { label: 'Billable Hrs', align: 'right' }, { label: 'Util %', align: 'right' }]}
                rows={weeklyReportStats.teamStats.map((team) => ({
                    id: team.id,
                    label: team.name,
                    metrics: [{ value: `£${team.revenue?.toLocaleString() || '0'}`, className: 'font-medium text-green-700' }, { value: team.billableHours.toFixed(1) }],
                    utilization: { value: team.capacity > 0 ? (team.billableHours / team.capacity) * 100 : 0 }
                }))}
            />
        </div>
    </div>
  );
};
