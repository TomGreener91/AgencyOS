
import React, { useMemo } from 'react';
import { Card } from '../Shared/UI/Card';
import { Badge } from '../Shared/UI/Badge';
import { Project, Client, Allocation, Team, Staff, LeaveRequest, Region, Office, StaffHistory, Quote } from '../../types';
import { CheckCircle, Activity, FileQuestion, Trophy, Users, MapPin, TrendingUp } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend, BarChart, CartesianGrid, XAxis, YAxis, Bar } from 'recharts';
import { getWorkingDaysCount, getStaffNetCapacity } from '../../utils/dashboardUtils';
import { calculateApprovedProjectBudget } from '../../utils/projectUtils';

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

  const revenueByClient = clients.map(c => ({
    name: c.name,
    value: filteredProjects
        .filter(p => p.clientId === c.id)
        .reduce((acc, p) => {
            if (p.status === 'Closed' && p.closureType !== 'Won') return acc;
            const isSecure = p.status === 'Active' || p.status === 'Closed';
            const projectQuotes = quotes.filter(q => q.projectId === p.id);
            const approvedBudget = calculateApprovedProjectBudget(projectQuotes);
            return acc + (isSecure ? approvedBudget : (p.estimatedBudgetValue || 0));
        }, 0)
  })).filter(d => d.value > 0);

  const COLORS = ['#0ea5e9', '#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981'];

  return (
    <>
      {showFinancials && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="flex items-center p-4 border-l-4 border-l-green-500">
            <div className="p-3 bg-green-50 rounded-full mr-4">
              <CheckCircle className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Revenue Delivered</p>
              <h4 className="text-2xl font-bold text-gray-900">£{stats.revenueDelivered?.toLocaleString()}</h4>
              <span className="text-xs text-gray-400">Closed Won</span>
            </div>
          </Card>
          
          <Card className="flex items-center p-4 border-l-4 border-l-blue-500">
            <div className="p-3 bg-blue-50 rounded-full mr-4">
              <Activity className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Revenue Active</p>
              <h4 className="text-2xl font-bold text-gray-900">£{stats.revenueActive?.toLocaleString()}</h4>
              <span className="text-xs text-gray-400">In Progress</span>
            </div>
          </Card>
  
          <Card className="flex items-center p-4 border-l-4 border-l-amber-500">
            <div className="p-3 bg-amber-50 rounded-full mr-4">
              <FileQuestion className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Revenue Quoted</p>
              <h4 className="text-2xl font-bold text-gray-900">£{stats.revenueQuoted?.toLocaleString()}</h4>
              <span className="text-xs text-gray-400">Pipeline Est.</span>
            </div>
          </Card>
  
          <Card className="flex items-center p-4 border-l-4 border-l-purple-500">
            <div className="p-3 bg-purple-50 rounded-full mr-4">
              <Trophy className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Win / Loss Ratio</p>
              <h4 className="text-2xl font-bold text-gray-900">{winRatio}%</h4>
              <span className="text-xs text-gray-400">{stats.wonCount} Won / {stats.lostCount} Lost</span>
            </div>
          </Card>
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
          {revenueByClient.length > 0 ? (
          <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueByClient} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={100} tick={{fontSize: 12}} />
                  <Tooltip formatter={(value) => `£${Number(value)?.toLocaleString()}`} />
                  <Bar dataKey="value" fill="#0ea5e9" radius={[0, 4, 4, 0]} barSize={20}>
                  {revenueByClient.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                  </Bar>
              </BarChart>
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
