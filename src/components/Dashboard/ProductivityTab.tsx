
import React, { useMemo, useState } from 'react';
import { Card } from '../Shared/UI/Card';
import { Allocation, Team, Staff, LeaveRequest, StaffHistory } from '../../types';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ReferenceLine } from 'recharts';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getMonday, addDays, getWeekNumber, getWorkingDaysCount, getStaffLeaveHoursByType, formatDateKey, getStaffNetCapacity } from '../../utils/dashboardUtils';
import { dataService } from '../../services/dataService';

interface ProductivityTabProps {
  allocations: Allocation[];
  teams: Team[];
  staff: Staff[];
  leaveRequests: LeaveRequest[];
  staffHistory: StaffHistory[];
  startDate: string;
  endDate: string;
  viewMode: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
}

const LINE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export const ProductivityTab: React.FC<ProductivityTabProps> = ({ allocations, teams, staff, leaveRequests, staffHistory, startDate, endDate, viewMode }) => {
  const [trendMode, setTrendMode] = useState<'confirmed' | 'total'>('confirmed');
  const showLeave = false;

  // --- Productivity Trend Logic ---
  const productivityTrend = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const dataPoints: any[] = [];
    let current = new Date(start);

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
            case 'weekly': return `Wk ${getWeekNumber(date)}`;
            case 'monthly': return date.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
            case 'quarterly': return `Q${Math.floor(date.getMonth()/3) + 1} ${shortYear}`;
            case 'yearly': return date.getFullYear().toString();
        }
    };

    while (current <= end) {
        const bucketEnd = new Date(advance(current));
        bucketEnd.setMilliseconds(-1);
        const effectiveEnd = bucketEnd > end ? end : bucketEnd;
        const point: any = { name: getLabel(current) };

        teams.forEach(team => {
            const teamStaff = staff.filter(s => s.teamId === team.id);
            if (teamStaff.length === 0) {
                point[team.name] = 0;
                point[`${team.name} (Total)`] = 0;
                return;
            }
            
            let totalCapacity = 0;
            let totalLeaveHours = 0;

            teamStaff.forEach(s => {
                const { netCapacity, grossCapacity, leaveHours } = getStaffNetCapacity(s, current, effectiveEnd, leaveRequests, staffHistory);
                if (showLeave) {
                    totalCapacity += grossCapacity;
                    totalLeaveHours += leaveHours;
                } else {
                    totalCapacity += netCapacity;
                }
            });

            let confirmedHours = 0;
            let provisionalHours = 0;
            allocations.filter(a => teamStaff.some(s => s.id === a.staffId)).forEach(alloc => {
                const aStart = new Date(alloc.startDate);
                const aEnd = new Date(alloc.endDate);
                aEnd.setHours(23, 59, 59, 999);
                const overlapStart = aStart < current ? current : aStart;
                const overlapEnd = aEnd > effectiveEnd ? effectiveEnd : aEnd;

                if (overlapStart <= overlapEnd) {
                    const overlapDays = getWorkingDaysCount(overlapStart, overlapEnd);
                    const allocDurationDays = getWorkingDaysCount(aStart, aEnd);
                    if (allocDurationDays > 0) {
                        const hoursForOverlap = (alloc.hours / allocDurationDays) * overlapDays;
                        if (alloc.status === 'Confirmed') {
                            confirmedHours += hoursForOverlap;
                        } else {
                            provisionalHours += hoursForOverlap;
                        }
                    }
                }
            });

            const utilConfirmed = totalCapacity > 0 ? (confirmedHours / totalCapacity) * 100 : 0;
            const utilTotal = totalCapacity > 0 ? ((confirmedHours + provisionalHours) / totalCapacity) * 100 : 0;
            point[team.name] = Math.round(utilConfirmed);
            point[`${team.name} (Total)`] = Math.round(utilTotal);
        });
        dataPoints.push(point);
        current = advance(current);
    }
    return dataPoints;
  }, [allocations, teams, staff, startDate, endDate, viewMode, leaveRequests, showLeave, staffHistory]);

  // --- Utilization Logic (Range Average) ---
  const teamUtilizationSummary = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    
    return teams.map(team => {
      const teamStaff = staff.filter(s => s.teamId === team.id);
      let totalCapacity = 0;
      let totalLeaveHours = 0;

      teamStaff.forEach(s => {
          const { netCapacity, grossCapacity, leaveHours } = getStaffNetCapacity(s, start, end, leaveRequests, staffHistory);
          totalLeaveHours += leaveHours;
          totalCapacity += showLeave ? grossCapacity : netCapacity;
      });

      if (totalCapacity === 0) return { id: team.id, name: team.name, utilConfirmed: 0, utilProvisional: 0, utilLeave: 0 };

      let confirmedHours = 0;
      let provisionalHours = 0;
      
      allocations.filter(a => teamStaff.some(s => s.id === a.staffId)).forEach(alloc => {
        const allocStart = new Date(alloc.startDate);
        const allocEnd = new Date(alloc.endDate);
        allocEnd.setHours(23, 59, 59, 999);
        const overlapStart = allocStart < start ? start : allocStart;
        const overlapEnd = allocEnd > end ? end : allocEnd;
        if (overlapStart <= overlapEnd) {
           const overlapDays = getWorkingDaysCount(overlapStart, overlapEnd);
           const totalAllocDays = getWorkingDaysCount(allocStart, allocEnd);
           if (totalAllocDays > 0) {
             const hoursContribution = (alloc.hours / totalAllocDays) * overlapDays;
             if (alloc.status === 'Confirmed') confirmedHours += hoursContribution;
             else provisionalHours += hoursContribution;
           }
        }
      });
      const utilConfirmed = Math.round((confirmedHours / totalCapacity) * 100);
      const utilProvisional = Math.round((provisionalHours / totalCapacity) * 100);
      const utilLeave = showLeave ? Math.round((totalLeaveHours / totalCapacity) * 100) : 0;

      return { id: team.id, name: team.name, utilConfirmed, utilProvisional, utilLeave };
    });
  }, [teams, staff, allocations, startDate, endDate, leaveRequests, showLeave, staffHistory]);

  // --- Period Breakdown Per Team ---
  const teamPeriodBreakdown = useMemo(() => {
    const buckets: any[] = [];
    let current = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    
    if (viewMode === 'weekly') {
        current = getMonday(current);
    }
    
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

    const breakdown: Record<string, any[]> = {};
    teams.forEach(team => {
        const teamStaff = staff.filter(s => s.teamId === team.id);
        const chartData = buckets.map(bucket => {
            let capacity = 0;
            let leaveBreakdown = { annual: 0, sick: 0, other: 0, total: 0 };

            teamStaff.forEach(s => {
                const { netCapacity, grossCapacity } = getStaffNetCapacity(s, bucket.start, bucket.end, leaveRequests, staffHistory);
                
                // Get Detailed Leave
                const leaves = getStaffLeaveHoursByType(s.id, bucket.start, bucket.end, leaveRequests, s.workingDays);
                leaveBreakdown.annual += leaves.annual;
                leaveBreakdown.sick += leaves.sick;
                leaveBreakdown.other += leaves.other;
                leaveBreakdown.total += leaves.total;

                if (showLeave) {
                    capacity += grossCapacity;
                } else {
                    capacity += netCapacity;
                }
            });

            let confirmed = 0;
            let provisional = 0;

            if (capacity > 0) {
                allocations.filter(a => teamStaff.some(s => s.id === a.staffId)).forEach(alloc => {
                    const allocStart = new Date(alloc.startDate);
                    const allocEnd = new Date(alloc.endDate);
                    allocEnd.setHours(23,59,59,999);
                    const overlapStart = allocStart < bucket.start ? bucket.start : allocStart;
                    const overlapEnd = allocEnd > bucket.end ? bucket.end : allocEnd;
                    if (overlapStart <= overlapEnd) {
                        const overlapDays = getWorkingDaysCount(overlapStart, overlapEnd);
                        const totalAllocDays = getWorkingDaysCount(allocStart, allocEnd);
                        if (totalAllocDays > 0) {
                            const hours = (alloc.hours / totalAllocDays) * overlapDays;
                            if (alloc.status === 'Confirmed') confirmed += hours;
                            else provisional += hours;
                        }
                    }
                });
            }
            
            return {
                name: bucket.subLabel,
                fullLabel: bucket.label,
                confirmed: capacity > 0 ? Math.round((confirmed / capacity) * 100) : 0,
                provisional: capacity > 0 ? Math.round((provisional / capacity) * 100) : 0,
                annual: (showLeave && capacity > 0) ? Math.round((leaveBreakdown.annual / capacity) * 100) : 0,
                sick: (showLeave && capacity > 0) ? Math.round((leaveBreakdown.sick / capacity) * 100) : 0,
                other: (showLeave && capacity > 0) ? Math.round((leaveBreakdown.other / capacity) * 100) : 0,
            };
        });
        breakdown[team.id] = chartData;
    });
    return breakdown;
  }, [startDate, endDate, teams, staff, allocations, leaveRequests, showLeave, staffHistory, viewMode]);

  const viewModeLabel = viewMode.charAt(0).toUpperCase() + viewMode.slice(1);

  return (
    <div className="space-y-6">
        <div className="flex justify-between items-center mb-2">
            <h2 className="text-xl font-bold text-gray-900">Productivity Analysis</h2>
        </div>

        <Card title="Overall Trends" description={`Historical team ${trendMode === 'confirmed' ? 'confirmed' : 'total (confirmed + provisional)'} utilization over time based on Net Available Capacity.`}>
            <div className="flex justify-end mb-4">
                <div className="bg-gray-100 p-1 rounded-lg inline-flex">
                    <button 
                        onClick={() => setTrendMode('confirmed')}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${trendMode === 'confirmed' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Confirmed Only
                    </button>
                    <button 
                        onClick={() => setTrendMode('total')}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${trendMode === 'total' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Total (inc. Tentative)
                    </button>
                </div>
            </div>
            <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={productivityTrend} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{fontSize: 12}} />
                        <YAxis unit="%" tick={{fontSize: 12}} domain={[0, 'auto']} />
                        <Tooltip />
                        <Legend />
                        {teams.map((team, index) => (
                            <Line 
                                key={team.id}
                                type="monotone" 
                                dataKey={trendMode === 'confirmed' ? team.name : `${team.name} (Total)`} 
                                name={team.name}
                                stroke={LINE_COLORS[index % LINE_COLORS.length]} 
                                strokeWidth={2}
                                dot={{r: 3}}
                                activeDot={{r: 6}}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </Card>

        {/* 3. Average Utilisation Range */}
        <Card title="Average Utilisation (Selected Range)">
            <div className="flex items-center justify-between mb-4 text-xs text-gray-500 border-b border-gray-100 pb-2">
                <span className="italic">Aggregated performance from {new Date(startDate).toLocaleDateString()} to {new Date(endDate).toLocaleDateString()}</span>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-emerald-500 rounded-sm"></div><span>Confirmed</span></div>
                    {showLeave && <div className="flex items-center gap-1"><div className="w-3 h-3 bg-blue-400 rounded-sm"></div><span>Leave</span></div>}
                    <div className="flex items-center gap-1"><div className="w-3 h-3 bg-amber-400 rounded-sm"></div><span>Provisional</span></div>
                </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {teamUtilizationSummary.map(team => (
                    <div key={team.id} className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                        <div className="flex justify-between items-center mb-2">
                            <span className="font-bold text-gray-700">{team.name}</span>
                            <span className="text-sm font-mono font-bold text-gray-900">{team.utilConfirmed + team.utilProvisional + (showLeave ? team.utilLeave : 0)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden flex">
                            <div className="h-full bg-emerald-500" style={{ width: `${Math.min(team.utilConfirmed, 100)}%` }} />
                            {showLeave && <div className="h-full bg-blue-400" style={{ width: `${Math.min(team.utilLeave, 100 - team.utilConfirmed)}%` }} />}
                            <div className="h-full bg-amber-400" style={{ width: `${Math.min(team.utilProvisional, 100 - (team.utilConfirmed + (showLeave ? team.utilLeave : 0)))}%` }} />
                        </div>
                        <div className="flex justify-between text-[10px] text-gray-500 mt-1 px-1">
                            <span>Conf: {team.utilConfirmed}%</span>
                            {showLeave && <span>Lve: {team.utilLeave}%</span>}
                            <span>Prov: {team.utilProvisional}%</span>
                        </div>
                    </div>
                ))}
            </div>
        </Card>

        {/* 4. Period Breakdown Per Team */}
        <div>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-gray-900 px-1">{viewModeLabel} Breakdown per Team</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {teams.map(team => {
                    const data = teamPeriodBreakdown[team.id] || [];
                    return (
                        <Card key={team.id} title={team.name} className="h-80 flex flex-col" noPadding>
                            <div className="flex-1 p-6 h-full min-h-[250px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={data} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <XAxis dataKey="name" tick={{fontSize: 10}} />
                                        <YAxis unit="%" tick={{fontSize: 10}} domain={[0, 100]} />
                                        <Tooltip 
                                            cursor={{fill: '#f3f4f6'}}
                                            content={({ active, payload, label }) => {
                                                if (active && payload && payload.length) {
                                                    const getVal = (key: string) => payload.find(p => p.dataKey === key)?.value || 0;
                                                    return (
                                                        <div className="bg-white p-2 border border-gray-200 shadow-lg rounded text-xs">
                                                            <p className="font-bold mb-1">{payload[0].payload.fullLabel}</p>
                                                            <div className="flex items-center gap-2 text-emerald-600">
                                                                <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                                                                Confirmed: {getVal('confirmed')}%
                                                            </div>
                                                            <div className="flex items-center gap-2 text-amber-600">
                                                                <div className="w-2 h-2 bg-amber-400 rounded-full"></div>
                                                                Provisional: {getVal('provisional')}%
                                                            </div>
                                                            {showLeave && (
                                                                <>
                                                                    {getVal('annual') > 0 && <div className="flex items-center gap-2 text-blue-600"><div className="w-2 h-2 bg-blue-300 rounded-full"></div>Annual: {getVal('annual')}%</div>}
                                                                    {getVal('sick') > 0 && <div className="flex items-center gap-2 text-red-600"><div className="w-2 h-2 bg-red-300 rounded-full"></div>Sick: {getVal('sick')}%</div>}
                                                                    {getVal('other') > 0 && <div className="flex items-center gap-2 text-purple-600"><div className="w-2 h-2 bg-purple-300 rounded-full"></div>Other: {getVal('other')}%</div>}
                                                                </>
                                                            )}
                                                            <div className="mt-1 pt-1 border-t border-gray-100 font-bold text-gray-700">
                                                                Total: {payload.reduce((sum, item) => sum + Number(item.value), 0)}%
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
                                        <ReferenceLine y={100} stroke="#cbd5e1" strokeDasharray="3 3" />
                                        {showLeave && <Bar dataKey="annual" stackId="a" fill="#93c5fd" name="Annual Leave" />}
                                        {showLeave && <Bar dataKey="sick" stackId="a" fill="#fca5a5" name="Sick Leave" />}
                                        {showLeave && <Bar dataKey="other" stackId="a" fill="#d8b4fe" name="Other Leave" />}
                                        <Bar dataKey="confirmed" stackId="a" fill="#10b981" name="Confirmed" />
                                        <Bar dataKey="provisional" stackId="a" fill="#fbbf24" name="Provisional" />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    );
                })}
            </div>
        </div>
    </div>
  );
};
