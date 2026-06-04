
import React, { useMemo, useState } from 'react';
import { Card } from '../Shared/UI/Card';
import { PerformanceTable } from './PerformanceTable';
import { Project, Allocation, Team, Staff, StaffHistory, LeaveRequest, Region, Office } from '../../types';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, BarChart, Bar, Cell, Legend } from 'recharts';
import { getWorkingDaysCount, getStaffLeaveHours, getWeekNumber, isWorkingDay, getStaffNetCapacity, getStaffHistoryForDate } from '../../utils/dashboardUtils';

interface YearlyReportTabProps {
  allocations: Allocation[];
  projects: Project[];
  staff: Staff[];
  staffHistory: StaffHistory[];
  teams: Team[];
  leaveRequests: LeaveRequest[];
  regions: Region[];
  offices: Office[];
  selectedReportYear: number;
}

export const YearlyReportTab: React.FC<YearlyReportTabProps> = ({ allocations, projects, staff, staffHistory, teams, leaveRequests, regions, offices, selectedReportYear }) => {

  const yearlyReportStats = useMemo(() => {
    const yearStart = new Date(selectedReportYear, 0, 1);
    const yearEnd = new Date(selectedReportYear, 11, 31, 23, 59, 59);

    const weeklyData = Array.from({length: 53}, (_, i) => {
        const d = new Date(yearStart);
        d.setDate(d.getDate() + (i * 7));
        return { name: `${i+1}`, revenue: 0, cost: 0, date: d, cumulativeRevenue: 0 };
    });

    const staffStats = new Map<string, { id: string, name: string, teamId: string, capacity: number, billable: number, revenue: number, cost: number }>();
    staff.forEach(s => {
        // Init stats for everyone, we check dates later
        staffStats.set(s.id, { id: s.id, name: s.fullName, teamId: s.teamId, capacity: 0, billable: 0, revenue: 0, cost: 0 });
    });

    const teamStats = new Map<string, { id: string, name: string, capacity: number, billable: number, confirmedHours: number, provisionalHours: number, revenue: number, cost: number }>();
    teams.forEach(t => teamStats.set(t.id, { id: t.id, name: t.name, capacity: 0, billable: 0, confirmedHours: 0, provisionalHours: 0, revenue: 0, cost: 0 }));

    const officeStatsMap = new Map<string, {id: string, name: string, region: string, regionId: string, revenue: number, capacity: number, billable: number}>();
    offices.forEach(o => {
        const region = regions.find(r => r.id === o.regionId)?.name || 'Unknown';
        officeStatsMap.set(o.id, { id: o.id, name: o.name, region, regionId: o.regionId, revenue: 0, capacity: 0, billable: 0 });
    });

    // 1. Annual Capacity
    let currentWeek = new Date(yearStart);
    while (currentWeek <= yearEnd) {
        const nextWeek = new Date(currentWeek);
        nextWeek.setDate(nextWeek.getDate() + 7);
        const effectiveEnd = nextWeek > yearEnd ? yearEnd : nextWeek;
        
        staff.forEach(s => {
            const { netCapacity } = getStaffNetCapacity(s, currentWeek, effectiveEnd, leaveRequests, staffHistory);

            const st = staffStats.get(s.id); if (st) st.capacity += netCapacity;
            const tm = teamStats.get(s.teamId); if (tm) tm.capacity += netCapacity;
            const off = officeStatsMap.get(s.officeId); if (off) off.capacity += netCapacity;
        });
        currentWeek = nextWeek;
    }

    // 2. Allocations
    allocations.forEach(alloc => {
        const aStart = new Date(alloc.startDate);
        const aEnd = new Date(alloc.endDate);
        const overlapStart = aStart < yearStart ? yearStart : aStart;
        const overlapEnd = aEnd > yearEnd ? yearEnd : aEnd;

        if (overlapStart <= overlapEnd) {
            const staffMember = staff.find(s => s.id === alloc.staffId);
            if (!staffMember) return;
            const workingDays = staffMember.workingDays || [1,2,3,4,5];

            const daysInOverlap = getWorkingDaysCount(overlapStart, overlapEnd, workingDays as number[]); 
            const totalAllocDays = getWorkingDaysCount(aStart, aEnd, workingDays as number[]); 

            if (daysInOverlap > 0 && totalAllocDays > 0) {
                const hours = (alloc.hours / totalAllocDays) * daysInOverlap;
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

                        // Add to weekly chart data
                        const weekNum = getWeekNumber(calcCursor);
                        const weekIndex = weekNum - 1;
                        if (weeklyData[weekIndex]) {
                            weeklyData[weekIndex].revenue += dayRevenue;
                        }
                    }
                    calcCursor.setDate(calcCursor.getDate() + 1);
                }

                const st = staffStats.get(alloc.staffId);
                if (st) {
                    st.cost += periodCost;
                    st.revenue += periodRevenue;
                    if (alloc.billableType === 'Productive') st.billable += hours;
                }

                if (staffMember) {
                    const tm = teamStats.get(staffMember.teamId);
                    if (tm) {
                        tm.cost += periodCost;
                        tm.revenue += periodRevenue;
                        if (alloc.status === 'Confirmed') tm.confirmedHours += hours;
                        else tm.provisionalHours += hours;
                        
                        if (alloc.billableType === 'Productive') {
                            tm.billable += hours;
                        }
                    }
                    const off = officeStatsMap.get(staffMember.officeId);
                    if (off) {
                        off.revenue += periodRevenue;
                        if (alloc.billableType === 'Productive') off.billable += hours;
                    }
                }
            }
        }
    });

    const regionStatsMap = new Map<string, { id: string, name: string, revenue: number, capacity: number, billable: number }>();
    regions.forEach(r => regionStatsMap.set(r.id, { id: r.id, name: r.name, revenue: 0, capacity: 0, billable: 0 }));
    officeStatsMap.forEach(off => {
        const reg = regionStatsMap.get(off.regionId);
        if (reg) { reg.revenue += off.revenue; reg.capacity += off.capacity; reg.billable += off.billable; }
    });

    let leave = { annual: 0, sick: 0, other: 0, total: 0 };
    leaveRequests.forEach(req => {
        if (req.status !== 'Approved') return;
        const lStart = new Date(req.startDate);
        const lEnd = new Date(req.endDate);
        const overlapStart = lStart < yearStart ? yearStart : lStart;
        const overlapEnd = lEnd > yearEnd ? yearEnd : lEnd;
        if (overlapStart <= overlapEnd) {
            const staffMember = staff.find(s => s.id === req.staffId);
            const workingDays = staffMember?.workingDays || [1,2,3,4,5];
            const days = getWorkingDaysCount(overlapStart, overlapEnd, workingDays as number[]);
            if (req.leaveType === 'Annual') leave.annual += days;
            else if (req.leaveType === 'Sick') leave.sick += days;
            else leave.other += days;
        }
    });
    leave.total = leave.annual + leave.sick + leave.other;

    let runningTotal = 0;
    const chartData = weeklyData.map(d => {
        runningTotal += d.revenue;
        return { ...d, revenue: Math.round(d.revenue), cumulativeRevenue: Math.round(runningTotal) };
    });

    const totalRevenue = Array.from(teamStats.values()).reduce((sum, t) => sum + t.revenue, 0);
    const totalCost = Array.from(teamStats.values()).reduce((sum, t) => sum + t.cost, 0);

    const totalBillable = Array.from(teamStats.values()).reduce((sum, t) => sum + t.billable, 0);
    const totalCapacity = Array.from(teamStats.values()).reduce((sum, t) => sum + t.capacity, 0);

    return {
        chartData,
        teamStats: Array.from(teamStats.values()),
        // Filter staff stats to only show those who had capacity or revenue in the year
        staffStats: Array.from(staffStats.values()).filter(s => s.capacity > 0 || s.revenue > 0),
        officeStats: Array.from(officeStatsMap.values()).sort((a,b) => a.region.localeCompare(b.region)),
        regionStats: Array.from(regionStatsMap.values()),
        leave,
        totalRevenue,
        totalCost,
        margin: totalRevenue - totalCost,
        totalBillable,
        totalCapacity,
        globalUtilization: totalCapacity > 0 ? (totalBillable / totalCapacity) * 100 : 0
    };
  }, [selectedReportYear, allocations, projects, staff, staffHistory, teams, leaveRequests, offices, regions]);

  return (
    <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-4 flex flex-col justify-center border-l-4 border-l-blue-600">
                <div className="text-xs text-gray-500 font-bold uppercase mb-1">Total Revenue</div>
                <div className="text-2xl font-bold text-gray-900">£{yearlyReportStats.totalRevenue?.toLocaleString(undefined, { maximumFractionDigits: 0 }) || '0'}</div>
            </Card>
            <Card className="p-4 flex flex-col justify-center border-l-4 border-l-purple-600">
                <div className="text-xs text-gray-500 font-bold uppercase mb-1">Utilization</div>
                <div className="text-2xl font-bold text-purple-700">{yearlyReportStats.globalUtilization.toFixed(1)}%</div>
                <div className="text-xs text-gray-400 mt-1">{yearlyReportStats.totalBillable.toFixed(0)} / {yearlyReportStats.totalCapacity.toFixed(0)} Hours</div>
            </Card>
        </div>

        <Card title="Team Utilization Overview" className="mb-6">
            <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                        data={yearlyReportStats.teamStats.map(t => ({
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

        <Card title="Revenue to Date" description={`Cumulative revenue recognition for ${selectedReportYear}`}>
            <div className="h-80 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={yearlyReportStats.chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{fontSize: 10}} interval={3} />
                        <YAxis tickFormatter={(value) => `£${(value/1000).toFixed(0)}k`} />
                        <Tooltip formatter={(value) => `£${Number(value)?.toLocaleString() || '0'}`} labelFormatter={(label) => `Week ${label}`} />
                        <Area type="monotone" dataKey="cumulativeRevenue" stroke="#3b82f6" fill="#93c5fd" fillOpacity={0.3} name="Cumulative Revenue" />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card title="Leave & Absence" className="xl:col-span-1">
                <div className="space-y-4">
                    <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                        <span className="font-medium text-gray-700">Total Leave Days</span>
                        <span className="font-bold text-xl">{yearlyReportStats.leave.total}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <div className="text-center p-2 border border-gray-100 rounded bg-blue-50/50">
                            <div className="text-xs text-gray-500 uppercase">Annual</div>
                            <div className="font-bold text-blue-700">{yearlyReportStats.leave.annual}</div>
                        </div>
                        <div className="text-center p-2 border border-gray-100 rounded bg-red-50/50">
                            <div className="text-xs text-gray-500 uppercase">Sick</div>
                            <div className="font-bold text-red-700">{yearlyReportStats.leave.sick}</div>
                        </div>
                        <div className="text-center p-2 border border-gray-100 rounded bg-slate-50/50">
                            <div className="text-xs text-gray-500 uppercase">Other</div>
                            <div className="font-bold text-slate-700">{yearlyReportStats.leave.other}</div>
                        </div>
                    </div>
                </div>
            </Card>

            <div className="xl:col-span-2">
                <PerformanceTable
                    title="Region Utilisation"
                    headers={[{ label: 'Region' }, { label: 'Revenue', align: 'right' }, { label: 'Utilisation', align: 'right' }]}
                    rows={yearlyReportStats.regionStats.map(reg => ({
                        id: reg.id,
                        label: reg.name,
                        metrics: [{ value: `£${reg.revenue?.toLocaleString() || '0'}`, className: 'font-medium' }],
                        utilization: { value: reg.capacity > 0 ? (reg.billable / reg.capacity) * 100 : 0 }
                    }))}
                    emptyMessage="No region data available."
                />
            </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PerformanceTable
                title="Office Utilisation"
                headers={[{ label: 'Location' }, { label: 'Region', align: 'left' }, { label: 'Revenue', align: 'right' }, { label: 'Utilisation', align: 'right' }]}
                rows={yearlyReportStats.officeStats.map(office => ({
                    id: office.id,
                    label: office.name,
                    icon: <MapPin className="w-4 h-4" />,
                    metrics: [{ value: office.region, align: 'left', className: 'text-gray-500' }, { value: `£${office.revenue?.toLocaleString() || '0'}`, className: 'font-medium' }],
                    utilization: { value: office.capacity > 0 ? (office.billable / office.capacity) * 100 : 0 }
                }))}
                emptyMessage="No office data available."
            />

            <PerformanceTable
                title="Team Performance"
                headers={[{ label: 'Team' }, { label: 'Revenue', align: 'right' }, { label: 'Util %', align: 'right' }]}
                rows={yearlyReportStats.teamStats.map((team: any) => ({
                    id: team.id,
                    label: team.name,
                    metrics: [{ value: `£${Math.round(team.revenue || 0)?.toLocaleString() || '0'}`, className: 'font-mono' }],
                    utilization: { value: team.capacity > 0 ? (team.billable / team.capacity) * 100 : 0 }
                }))}
            />
        </div>

        <PerformanceTable
            title="Individual Staff Performance"
            className="overflow-hidden"
            headers={[{ label: 'Staff Member' }, { label: 'Team', align: 'left' }, { label: 'Billable Hours', align: 'right' }, { label: 'Revenue Contrib.', align: 'right' }, { label: 'Utilisation', align: 'right' }]}
            rows={yearlyReportStats.staffStats.slice().sort((a: any, b: any) => b.revenue - a.revenue).map(s => {
                const teamName = teams.find(t => t.id === s.teamId)?.name || 'Unknown';
                return {
                    id: s.id,
                    label: s.name,
                    metrics: [{ value: teamName, align: 'left', className: 'text-gray-500' }, { value: Math.round(s.billable || 0) }, { value: `£${Math.round(s.revenue || 0)?.toLocaleString() || '0'}`, className: 'font-medium text-green-700' }],
                    utilization: { value: s.capacity > 0 ? (s.billable / s.capacity) * 100 : 0 }
                };
            })}
        />
    </div>
  );
};
