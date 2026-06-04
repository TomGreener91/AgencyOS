
import React, { useMemo } from 'react';
import { Card } from '../Shared/UI/Card';
import { StatCard } from '../Shared/UI/StatCard';
import { Badge } from '../Shared/UI/Badge';
import { Project, Client, Allocation, Team, Staff, LeaveRequest, Region, Office, StaffHistory, Quote } from '../../types';
import { CheckCircle, Activity, FileQuestion, Trophy, Users, MapPin, TrendingUp } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { getWorkingDaysCount, getStaffNetCapacity } from '../../utils/dashboardUtils';
import { calculateApprovedProjectBudget } from '../../utils/projectUtils';
import { useState } from 'react';

interface OverviewTabProps {
  projects: Project[];
  clients: Client[];
  allocations: Allocation[];
  teams: Team[];
  staff: Staff[];
  leaveRequests: LeaveRequest[];
  regions: Region[];
  offices: Office[];
  staffHistory: StaffHistory[];
  quotes: Quote[];
  startDate: string;
  endDate: string;
  showFinancials?: boolean;
  showResources?: boolean;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  projects, clients, allocations, teams, staff, leaveRequests, staffHistory, regions, offices, quotes, startDate, endDate,
  showFinancials = true,
  showResources = true
}) => {
  
  const [revenueDistributionMode, setRevenueDistributionMode] = useState<'value' | 'projects'>('value');

  // --- Filtering & Stats Logic ---
  const { stats, filteredProjects } = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    
    const relevant = projects.filter(p => {
      const pStart = new Date(p.startDate);
      const pEnd = new Date(p.dueDate);
      return pStart <= end && pEnd >= start;
    });

    const calculatedStats = relevant.reduce((acc, p) => {
        const projectQuotes = quotes.filter(q => q.projectId === p.id);
        const approvedBudget = calculateApprovedProjectBudget(projectQuotes);

        if (p.status === 'Closed' && p.closureType === 'Won') {
            acc.revenueDelivered += approvedBudget;
            acc.wonCount++;
        } else if (p.status === 'Active') {
            acc.revenueActive += approvedBudget;
            acc.activeCount++;
            acc.wonCount++;
        } else if (p.status === 'Quoting' || p.status === 'Lead') {
            acc.revenueQuoted += (p.estimatedBudgetValue || 0);
            acc.quotedCount++;
        } else if (p.status === 'Closed' && p.closureType === 'Lost') {
            acc.lostCount++;
        }
        return acc;
    }, { 
        revenueDelivered: 0, revenueActive: 0, revenueQuoted: 0, 
        wonCount: 0, lostCount: 0, activeCount: 0, quotedCount: 0
    });

    return { filteredProjects: relevant, stats: calculatedStats };
  }, [projects, quotes, startDate, endDate]);

  const totalSettled = stats.wonCount + stats.lostCount;
  const winRatio = totalSettled > 0 ? Math.round((stats.wonCount / totalSettled) * 100) : 0;

  // --- Resource Metrics ---
  const resourceMetrics = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    
    let totalCapacityHours = 0;
    let totalAllocatedHours = 0;
    let currentHeadcount = 0;

    // Use ALL staff (even archived) if they had capacity during the period
    const regionCounts: Record<string, number> = {};
    const teamCounts: Record<string, number> = {};

    staff.forEach(s => {
        const { netCapacity } = getStaffNetCapacity(s, start, end, leaveRequests, staffHistory);
        
        // Count them in Headcount stats only if they are active AT THE END of the reporting period
        // OR simply if they contributed capacity. Let's count if they had capacity > 0.
        if (netCapacity > 0) {
            currentHeadcount++;
            
            // Team Size
            const team = teams.find(t => t.id === s.teamId);
            if (team) teamCounts[team.name] = (teamCounts[team.name] || 0) + 1;
            
            // Region Size
            const office = offices.find(o => o.id === s.officeId);
            if (office) {
                const region = regions.find(r => r.id === office.regionId);
                const regionName = region ? region.name : 'Unknown';
                regionCounts[regionName] = (regionCounts[regionName] || 0) + 1;
            } else {
                regionCounts['Unassigned'] = (regionCounts['Unassigned'] || 0) + 1;
            }
        }
        
        totalCapacityHours += netCapacity;
    });

    // Utilisation
    allocations.forEach(alloc => {
        if (alloc.status !== 'Confirmed') return;
        const s = staff.find(st => st.id === alloc.staffId);
        if (!s) return;

        const aStart = new Date(alloc.startDate);
        const aEnd = new Date(alloc.endDate);
        aEnd.setHours(23, 59, 59, 999);

        const overlapStart = aStart < start ? start : aStart;
        const overlapEnd = aEnd > end ? end : aEnd;

        if (overlapStart <= overlapEnd) {
            const overlapDays = getWorkingDaysCount(overlapStart, overlapEnd);
            const totalAllocDays = getWorkingDaysCount(aStart, aEnd);
            if (totalAllocDays > 0) {
                totalAllocatedHours += (alloc.hours / totalAllocDays) * overlapDays;
            }
        }
    });

    const utilization = totalCapacityHours > 0 ? Math.round((totalAllocatedHours / totalCapacityHours) * 100) : 0;

    return { utilization, regionCounts, teamCounts, totalHeadcount: currentHeadcount };
  }, [staff, teams, regions, offices, allocations, startDate, endDate, leaveRequests, staffHistory]);

  const revenueByClient = useMemo(() => {
    return clients.map(c => {
      const clientProjects = filteredProjects.filter(p => p.clientId === c.id);
      
      const value = clientProjects.reduce((acc, p) => {
          if (p.status === 'Closed' && p.closureType !== 'Won') return acc;
          const isSecure = p.status === 'Active' || p.status === 'Closed';
          const projectQuotes = quotes.filter(q => q.projectId === p.id);
          const approvedBudget = calculateApprovedProjectBudget(projectQuotes);
          return acc + (isSecure ? approvedBudget : (p.estimatedBudgetValue || 0));
      }, 0);

      const projectCount = clientProjects.filter(p => !(p.status === 'Closed' && p.closureType !== 'Won')).length;

      return {
        name: c.name,
        value,
        projectCount
      };
    }).filter(d => revenueDistributionMode === 'value' ? d.value > 0 : d.projectCount > 0);
  }, [clients, filteredProjects, quotes, revenueDistributionMode]);

  const COLORS = ['#0ea5e9', '#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981'];

  return (
    <>
      {showFinancials && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
             color="green"

             icon={CheckCircle}
             title="Revenue Delivered"
             value={`£${stats.revenueDelivered?.toLocaleString()}`}
             subtitle="Closed Won"
          />
          <StatCard
             color="blue"

             icon={Activity}
             title="Revenue Active"
             value={`£${stats.revenueActive?.toLocaleString()}`}
             subtitle="In Progress"
          />
          <StatCard
             color="amber"

             icon={FileQuestion}
             title="Revenue Quoted"
             value={`£${stats.revenueQuoted?.toLocaleString()}`}
             subtitle="Pipeline Est."
          />
          <StatCard
             color="purple"

             icon={Trophy}
             title="Win / Loss Ratio"
             value={`${winRatio}%`}
             subtitle={`${stats.wonCount} Won / ${stats.lostCount} Lost`}
          />
        </div>
      )}

      {showResources && (
        <div>
          <h3 className="text-lg font-bold text-gray-900 mb-4 px-1 flex items-center">
              <Users className="w-5 h-5 mr-2 text-gray-500" /> Agency Resources
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="flex flex-col justify-center relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-10">
                      <Activity className="w-24 h-24" />
                  </div>
                  <div className="relative z-10">
                      <div className="text-sm font-medium text-gray-500 mb-1">Global Utilisation</div>
                      <div className="flex items-baseline gap-2 mb-2">
                          <span className="text-4xl font-bold text-gray-900">{resourceMetrics.utilization}%</span>
                          <span className="text-xs text-gray-400">of capacity booked</span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2 mb-2">
                          <div 
                              className={`h-2 rounded-full ${resourceMetrics.utilization > 85 ? 'bg-red-500' : resourceMetrics.utilization > 70 ? 'bg-green-500' : 'bg-amber-400'}`} 
                              style={{ width: `${Math.min(resourceMetrics.utilization, 100)}%` }}
                          ></div>
                      </div>
                      <p className="text-xs text-gray-400">Active Headcount: {resourceMetrics.totalHeadcount}</p>
                  </div>
              </Card>
  
              <Card title="Headcount by Region" className="flex flex-col">
                  <div className="flex-1 overflow-y-auto max-h-[160px] pr-2">
                      {Object.entries(resourceMetrics.regionCounts).length === 0 ? (
                          <p className="text-gray-400 text-sm italic">No active staff found.</p>
                      ) : (
                          <div className="space-y-2">
                              {Object.entries(resourceMetrics.regionCounts).map(([region, count]) => (
                                  <div key={region} className="flex justify-between items-center text-sm">
                                      <span className="flex items-center gap-2 text-gray-600">
                                          <MapPin className="w-3 h-3 text-gray-400" /> {region}
                                      </span>
                                      <Badge variant="neutral">{count} Staff</Badge>
                                  </div>
                              ))}
                          </div>
                      )}
                  </div>
              </Card>
  
              <Card title="Team Sizes" className="flex flex-col">
                  <div className="flex-1 overflow-y-auto max-h-[160px] pr-2">
                      {Object.entries(resourceMetrics.teamCounts).length === 0 ? (
                          <p className="text-gray-400 text-sm italic">No teams populated.</p>
                      ) : (
                          <div className="space-y-2">
                              {Object.entries(resourceMetrics.teamCounts).map(([team, count]) => (
                                  <div key={team} className="flex justify-between items-center text-sm">
                                      <span className="text-gray-700 font-medium truncate pr-2">{team}</span>
                                      <div className="flex items-center">
                                          <div className="w-20 bg-gray-100 rounded-full h-1.5 mr-2 hidden sm:block">
                                              <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${Math.min((Number(count) / (resourceMetrics.totalHeadcount || 1)) * 100, 100)}%` }}></div>
                                          </div>
                                          <span className="text-gray-500 text-xs w-6 text-right">{count}</span>
                                      </div>
                                  </div>
                              ))}
                          </div>
                      )}
                  </div>
              </Card>
          </div>
        </div>
      )}

      {showFinancials && (
        <Card title="Revenue Distribution" className="lg:col-span-2">
            <div className="flex justify-center mb-4">
                <div className="bg-gray-100 p-1 rounded-lg inline-flex">
                    <button 
                        onClick={() => setRevenueDistributionMode('value')}
                        className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${revenueDistributionMode === 'value' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        By Value
                    </button>
                    <button 
                        onClick={() => setRevenueDistributionMode('projects')}
                        className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${revenueDistributionMode === 'projects' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        By Projects
                    </button>
                </div>
            </div>
          {revenueByClient.length > 0 ? (
          <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                  <Pie
                    data={revenueByClient}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey={revenueDistributionMode === 'value' ? 'value' : 'projectCount'}
                  >
                  {revenueByClient.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                  </Pie>
                  <Tooltip formatter={(value) => revenueDistributionMode === 'value' ? `£${Number(value)?.toLocaleString()}` : `${value} Projects`} />
                  <Legend />
              </PieChart>
              </ResponsiveContainer>
          </div>
          ) : (
          <div className="h-64 flex items-center justify-center text-gray-400">
              No revenue data for this period
          </div>
          )}
        </Card>
      )}
    </>
  );
};
