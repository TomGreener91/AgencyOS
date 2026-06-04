
import React, { useEffect, useState, useMemo } from 'react';
import { PageLayout } from '../components/Shared/Layout/PageLayout';
import { dataService } from '../services/dataService';
import { Project, Client, Allocation, Team, Staff, StaffHistory, LeaveRequest, Region, Office, Quote, Permission } from '../types';
import { 
  PoundSterling, Filter, Activity, Layout, List, ArrowRight, ClipboardList, CalendarRange, BarChart2, TrendingUp, ChevronLeft, ChevronRight
} from 'lucide-react';
import { getMonday, addDays, formatDateKey, getWeekNumber } from '../utils/dashboardUtils';

// Import New Sub-Components
import { OverviewTab } from '../components/Dashboard/OverviewTab';
import { FinancialsTab } from '../components/Dashboard/FinancialsTab';
import { ProductivityTab } from '../components/Dashboard/ProductivityTab';
import { PipelineTab } from '../components/Dashboard/PipelineTab';
import { WeeklyReportTab } from '../components/Dashboard/WeeklyReportTab';
import { YearlyReportTab } from '../components/Dashboard/YearlyReportTab';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';

type ViewMode = 'weekly' | 'monthly' | 'quarterly' | 'yearly';
type DashboardTab = 'overview' | 'financials' | 'pipeline' | 'weekly_report' | 'yearly_report' | 'productivity';

interface DashboardPageProps {
  onNavigateToProject?: (id: string) => void;
  permissions?: Permission | null;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigateToProject, permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const canViewProductivity = isAdmin || permissions?.access?.resources?.enabled;

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');

  const handleTabChange = (tabId: DashboardTab) => {
    setActiveTab(tabId);
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [staffHistory, setStaffHistory] = useState<StaffHistory[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Advanced Filter State
  const [viewMode, setViewMode] = useState<ViewMode>('weekly');
  const [startDate, setStartDate] = useState(getMonday(new Date()).toISOString().split('T')[0]); 
  const [endDate, setEndDate] = useState(addDays(new Date(), 28).toISOString().split('T')[0]); // Default 4 weeks

  // Report Specific state
  const [selectedReportWeek, setSelectedReportWeek] = useState(() => getMonday(new Date()));
  const [selectedReportYear, setSelectedReportYear] = useState(() => new Date().getFullYear());

  useEffect(() => {
    (async () => {
        const [p, c, a, t, l, reg, off, q] = await Promise.all([
      dataService.getProjects(),
      dataService.getClients(),
      dataService.getAllocations(),
      dataService.getTeams(),
      dataService.getLeaveRequests(),
      dataService.getRegions(),
      dataService.getOffices(),
      dataService.getQuotesByProject('all')
    ]);
    
    setProjects(p);
    setClients(c);
    setAllocations(a);
    setTeams(t);
    setLeaveRequests(l);
    setRegions(reg);
    setOffices(off);
    setQuotes(q || []);
    
    const [staffList, histories, allAllowances] = await Promise.all([
      dataService.getStaff(),
      dataService.getStaffHistory('all'),
      dataService.getStaffAllowances()
    ]);
    
    const staffWithAllowances = staffList.map(s => ({
      ...s,
      leaveAllowances: allAllowances.filter((a: any) => a.staffId === s.id)
    }));
    
    setStaff(staffWithAllowances);
    setStaffHistory(histories);
    
    setLoading(false);
    })();
  }, []);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    const now = new Date();
    let newStart = new Date(now);
    let newEnd = new Date(now);

    switch (mode) {
        case 'weekly':
            newStart = getMonday(now);
            newEnd = addDays(newStart, 28);
            break;
        case 'monthly':
            newStart = new Date(now.getFullYear(), 0, 1);
            newEnd = new Date(now.getFullYear(), 11, 31);
            break;
        case 'quarterly':
            newStart = new Date(now.getFullYear() - 1, 0, 1); 
            newEnd = new Date(now.getFullYear(), 11, 31);
            break;
        case 'yearly':
            newStart = new Date(now.getFullYear() - 2, 0, 1);
            newEnd = new Date(now.getFullYear() + 1, 11, 31);
            break;
    }
    
    setStartDate(formatDateKey(newStart));
    setEndDate(formatDateKey(newEnd));
  };

  const quarterOptions = useMemo(() => {
      const options = [];
      const currentYear = new Date().getFullYear();
      for (let y = currentYear - 3; y <= currentYear + 3; y++) {
          for (let q = 0; q < 4; q++) {
              const start = new Date(y, q * 3, 1);
              options.push({
                  label: `Q${q + 1} ${y}`,
                  value: formatDateKey(start),
                  endValue: formatDateKey(new Date(y, q * 3 + 3, 0))
              });
          }
      }
      return options;
  }, []);

  const yearOptions = useMemo(() => {
      const options = [];
      const currentYear = new Date().getFullYear();
      for (let y = currentYear - 5; y <= currentYear + 5; y++) {
          options.push({ label: `${y}`, value: `${y}-01-01`, endValue: `${y}-12-31` });
      }
      return options;
  }, []);

  const handleQuarterStartChange = (val: string) => setStartDate(val);
  const handleQuarterEndChange = (val: string) => {
      const opt = quarterOptions.find(o => o.value === val);
      if (opt) setEndDate(opt.endValue);
  };

  const handleYearStartChange = (val: string) => setStartDate(val);
  const handleYearEndChange = (val: string) => {
      const opt = yearOptions.find(o => o.value === val);
      if (opt) setEndDate(opt.endValue);
  };

  const handleMonthStartChange = (val: string) => setStartDate(`${val}-01`);
  const handleMonthEndChange = (val: string) => {
      const [y, m] = val.split('-').map(Number);
      const end = new Date(y, m, 0); 
      setEndDate(formatDateKey(end));
  };

  if (loading) return <LoadingScreen message="Loading dashboard..." />;

  return (
    <PageLayout
      header={
        <div className="space-y-4">
          {/* Header */}
          <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div>
               <h1 className="text-2xl font-bold text-gray-900">Executive Dashboard</h1>
               <p className="text-gray-500">Real-time agency performance overview.</p>
            </div>
            
            {/* Date Filter Controls based on ViewMode */}
            {activeTab !== 'weekly_report' && activeTab !== 'yearly_report' && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full xl:w-auto">
                <div className="flex bg-gray-100 p-1 rounded-lg w-full sm:w-auto overflow-x-auto overflow-y-hidden no-scrollbar">
                    {['weekly', 'monthly', 'quarterly', 'yearly'].map((mode) => (
                        <button
                            key={mode}
                            onClick={() => handleViewModeChange(mode as ViewMode)}
                            className={`flex-1 sm:flex-none px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-all whitespace-nowrap ${viewMode === mode ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            {mode}
                        </button>
                    ))}
                </div>
                
                    <div className="flex items-center gap-2 bg-gray-50 p-1 rounded-lg border border-gray-200 w-full sm:w-auto">
                        <div className="relative flex-1 sm:flex-none">
                            {viewMode === 'weekly' && <input type="date" className="w-full sm:w-36 pl-3 pr-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" value={startDate} onChange={e => setStartDate(e.target.value)} />}
                            {viewMode === 'monthly' && <input type="month" className="w-full sm:w-36 pl-3 pr-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" value={startDate.substring(0, 7)} onChange={e => handleMonthStartChange(e.target.value)} />}
                            {viewMode === 'quarterly' && <select className="w-full sm:w-36 pl-3 pr-8 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer" value={quarterOptions.find(o => o.value <= startDate && o.endValue >= startDate)?.value || startDate} onChange={e => handleQuarterStartChange(e.target.value)}>{quarterOptions.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}</select>}
                            {viewMode === 'yearly' && <select className="w-full sm:w-28 pl-3 pr-8 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer" value={yearOptions.find(o => o.value.substring(0,4) === startDate.substring(0,4))?.value || startDate} onChange={e => handleYearStartChange(e.target.value)}>{yearOptions.map(y => <option key={y.value} value={y.value}>{y.label}</option>)}</select>}
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-400 shrink-0" />
                        <div className="relative flex-1 sm:flex-none">
                            {viewMode === 'weekly' && <input type="date" className="w-full sm:w-36 pl-3 pr-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" value={endDate} onChange={e => setEndDate(e.target.value)} />}
                            {viewMode === 'monthly' && <input type="month" className="w-full sm:w-36 pl-3 pr-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" value={endDate.substring(0, 7)} onChange={e => handleMonthEndChange(e.target.value)} />}
                            {viewMode === 'quarterly' && <select className="w-full sm:w-36 pl-3 pr-8 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer" value={quarterOptions.find(o => o.endValue === endDate || o.value === endDate)?.value} onChange={e => handleQuarterEndChange(e.target.value)}>{quarterOptions.map(q => <option key={q.value} value={q.value}>{q.label}</option>)}</select>}
                            {viewMode === 'yearly' && <select className="w-full sm:w-28 pl-3 pr-8 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer" value={yearOptions.find(o => o.endValue.substring(0,4) === endDate.substring(0,4))?.value} onChange={e => handleYearEndChange(e.target.value)}>{yearOptions.map(y => <option key={y.value} value={y.value}>{y.label}</option>)}</select>}
                        </div>
                    </div>
                </div>
            )}
            
            {activeTab === 'weekly_report' && (
                <div className="flex items-center justify-center bg-gray-50 border border-gray-200 rounded-lg p-1 w-full xl:w-auto mt-4 xl:mt-0 xl:ml-auto">
                    <button onClick={() => setSelectedReportWeek(addDays(selectedReportWeek, -7))} className="p-1 hover:bg-gray-200 rounded-md text-gray-600 transition-colors"><ChevronLeft className="w-5 h-5" /></button>
                    <div className="px-6 text-center">
                        <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wide leading-none pt-1 mb-1">Report Week</div>
                        <div className="text-sm font-bold text-gray-900 leading-tight">Week {getWeekNumber(selectedReportWeek)}</div>
                    </div>
                    <button onClick={() => setSelectedReportWeek(addDays(selectedReportWeek, 7))} className="p-1 hover:bg-gray-200 rounded-md text-gray-600 transition-colors"><ChevronRight className="w-5 h-5" /></button>
                </div>
            )}
            
            {activeTab === 'yearly_report' && (
                <div className="flex items-center justify-center bg-gray-50 border border-gray-200 rounded-lg p-1 w-full xl:w-auto mt-4 xl:mt-0 xl:ml-auto">
                    <button onClick={() => setSelectedReportYear(prev => prev - 1)} className="p-1 hover:bg-gray-200 rounded-md text-gray-600 transition-colors"><ChevronLeft className="w-5 h-5" /></button>
                    <div className="px-6 text-center">
                        <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wide leading-none pt-1 mb-1">Report Year</div>
                        <div className="text-sm font-bold text-gray-900 leading-tight">{selectedReportYear}</div>
                    </div>
                    <button onClick={() => setSelectedReportYear(prev => prev + 1)} className="p-1 hover:bg-gray-200 rounded-md text-gray-600 transition-colors"><ChevronRight className="w-5 h-5" /></button>
                </div>
            )}
          </div>

          {/* Tabs */}
          <div className="overflow-x-auto overflow-y-hidden no-scrollbar">
            <nav className="-mb-px flex space-x-8 px-2">
               {[
                 { id: 'overview', label: 'Overview', icon: Layout },
                 { id: 'financials', label: 'Financials', icon: PoundSterling },
                 { id: 'pipeline', label: 'Pipeline', icon: Filter },
                 { id: 'productivity', label: 'Productivity', icon: Activity, visible: canViewProductivity },
                 { id: 'weekly_report', label: 'Weekly Report', icon: ClipboardList },
                 { id: 'yearly_report', label: 'Yearly Report', icon: CalendarRange },
               ].filter(t => t.visible !== false).map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => handleTabChange(tab.id as DashboardTab)}
                    className={`
                      whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm flex items-center
                      ${activeTab === tab.id ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
                    `}
                  >
                    <tab.icon className="w-4 h-4 mr-2" />
                    {tab.label}
                  </button>
               ))}
            </nav>
          </div>
        </div>
      }
    >
      {/* Tab Content */}
      <div className="space-y-6">
         {activeTab === 'overview' && (
             <OverviewTab 
                projects={projects} clients={clients} allocations={allocations} teams={teams} 
                staff={staff} leaveRequests={leaveRequests} regions={regions} offices={offices} 
                staffHistory={staffHistory} startDate={startDate} endDate={endDate}
                quotes={quotes}
                showFinancials={true}
                showResources={canViewProductivity}
            />
         )}

         {activeTab === 'financials' && (
             <FinancialsTab 
                allocations={allocations} projects={projects} staff={staff} 
                staffHistory={staffHistory} startDate={startDate} endDate={endDate}
                viewMode={viewMode}
             />
         )}

         {activeTab === 'pipeline' && (
             <PipelineTab 
                projects={projects} clients={clients} 
                startDate={startDate} endDate={endDate} 
                onNavigateToProject={onNavigateToProject}
                quotes={quotes}
             />
         )}
         
         {activeTab === 'productivity' && (
             <ProductivityTab 
                allocations={allocations} teams={teams} staff={staff} 
                leaveRequests={leaveRequests} staffHistory={staffHistory}
                startDate={startDate} endDate={endDate} viewMode={viewMode}
             />
         )}

         {activeTab === 'weekly_report' && (
             <WeeklyReportTab 
                allocations={allocations} projects={projects} staff={staff} 
                staffHistory={staffHistory} teams={teams} leaveRequests={leaveRequests} 
                regions={regions} offices={offices}
                selectedReportWeek={selectedReportWeek}
             />
         )}

         {activeTab === 'yearly_report' && (
             <YearlyReportTab 
                allocations={allocations} projects={projects} staff={staff} 
                staffHistory={staffHistory} teams={teams} leaveRequests={leaveRequests} 
                regions={regions} offices={offices}
                selectedReportYear={selectedReportYear}
             />
         )}
      </div>
    </PageLayout>
  );
};
    