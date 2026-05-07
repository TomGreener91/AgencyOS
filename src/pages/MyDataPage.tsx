
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { dataService } from '../services/dataService';
import { Staff, Allocation, Project, LeaveRequest, HardwareItem, Team, Office, Region, Timesheet, StaffHistory, LeaveAllowance } from '../types';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { ResourceTimeline } from '../components/Resources/ResourceTimeline';
import { getWorkingDaysCount } from '../utils/dashboardUtils';
import { 
  Briefcase, 
  Calendar, 
  Monitor, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  User,
  MapPin,
  Mail,
  ChevronRight,
  TrendingUp,
  PieChart,
  History,
  Upload,
  Loader2
} from 'lucide-react';

interface MyDataPageProps {
  currentUser: Staff;
  onNavigateToProject: (projectId: string) => void;
  onNavigateToLeave: () => void;
  onAvatarUpdate?: (newUrl: string) => void;
}

export const MyDataPage: React.FC<MyDataPageProps> = ({ currentUser, onNavigateToProject, onNavigateToLeave, onAvatarUpdate }) => {
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [hardware, setHardware] = useState<HardwareItem[]>([]);
  const [timesheets, setTimesheets] = useState<Timesheet[]>([]);
  const [staffHistory, setStaffHistory] = useState<StaffHistory[]>([]);
  const [leaveAllowances, setLeaveAllowances] = useState<LeaveAllowance[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingAvatar, setUpdatingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [allAllocations, allProjects, allLeave, allHardware, allTeams, allOffices, allRegions, allTimesheets, allHistory, myAllowances] = await Promise.all([
          dataService.getAllocations(),
          dataService.getProjects(),
          dataService.getLeaveRequests(),
          dataService.getHardware(),
          dataService.getTeams(),
          dataService.getOffices(),
          dataService.getRegions(),
          dataService.getTimesheets(),
          dataService.getStaffHistory('all'),
          dataService.getStaffAllowances(currentUser.id)
        ]);

        // Filter data for the current user
        setAllocations(allAllocations.filter(a => a.staffId === currentUser.id));
        setProjects(allProjects);
        setLeaveRequests(allLeave.filter(l => l.staffId === currentUser.id));
        setHardware(allHardware.filter(h => h.assignedUserId === currentUser.id));
        setTimesheets(allTimesheets.filter(t => t.staffId === currentUser.id));
        setStaffHistory(allHistory);
        setLeaveAllowances(myAllowances);
        setTeams(allTeams);
        setOffices(allOffices);
        setRegions(allRegions);
      } catch (error) {
        console.error("Error fetching my data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [currentUser.id]);

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUpdatingAvatar(true);
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = reader.result as string;
        // Firestore limit is 1MB per document. Base64 adds overhead.
        if (base64String.length > 900000) {
          alert('Image is too large. Please select a smaller photo (under 600KB recommended).');
          setUpdatingAvatar(false);
          return;
        }
        
        await dataService.updateStaffProfile(currentUser.id, { avatarUrl: base64String });
        if (onAvatarUpdate) {
          onAvatarUpdate(base64String);
        }
        setUpdatingAvatar(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Error uploading avatar:", error);
      setUpdatingAvatar(false);
    }
  };

  const userTeam = teams.find(t => t.id === currentUser.teamId);
  const userOffice = offices.find(o => o.id === currentUser.officeId);
  const userRegion = userOffice ? regions.find(r => r.id === userOffice.regionId) : null;

  const monday = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const m = new Date(now.setDate(diff));
    m.setHours(0, 0, 0, 0);
    return m;
  }, []);

  const thisWeekRange = useMemo(() => {
    const start = new Date(monday);
    const end = new Date(monday);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end, startStr: start.toISOString().split('T')[0], endStr: end.toISOString().split('T')[0] };
  }, [monday]);

  const nextWeekRange = useMemo(() => {
    const start = new Date(monday);
    start.setDate(start.getDate() + 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end, startStr: start.toISOString().split('T')[0], endStr: end.toISOString().split('T')[0] };
  }, [monday]);

  const getWeeklyHours = (projectId: string, startStr: string, endStr: string) => {
    const pStart = new Date(startStr);
    const pEnd = new Date(endStr);
    pEnd.setHours(23, 59, 59, 999);

    const userAllocations = allocations.filter(a => 
      a.projectId === projectId && 
      a.staffId === currentUser.id &&
      a.status === 'Confirmed'
    );

    let total = 0;
    userAllocations.forEach(a => {
      const aStart = new Date(a.startDate);
      const aEnd = new Date(a.endDate);
      aEnd.setHours(23, 59, 59, 999);

      const oStart = aStart < pStart ? pStart : aStart;
      const oEnd = aEnd > pEnd ? pEnd : aEnd;

      if (oStart <= oEnd) {
        const totalDays = getWorkingDaysCount(aStart, aEnd, currentUser.workingDays);
        const overlapDays = getWorkingDaysCount(oStart, oEnd, currentUser.workingDays);
        if (totalDays > 0) {
          total += (a.hours / totalDays) * overlapDays;
        }
      }
    });
    return Math.round(total);
  };

  const thisWeekProjects = useMemo(() => {
    const activeIds = Array.from(new Set(
      allocations
        .filter(a => a.staffId === currentUser.id && a.status === 'Confirmed' && a.startDate <= thisWeekRange.endStr && a.endDate >= thisWeekRange.startStr)
        .map(a => a.projectId)
    ));
    return projects.filter(p => activeIds.includes(p.id));
  }, [allocations, currentUser.id, projects, thisWeekRange]);

  const nextWeekProjects = useMemo(() => {
    const activeIds = Array.from(new Set(
      allocations
        .filter(a => a.staffId === currentUser.id && a.status === 'Confirmed' && a.startDate <= nextWeekRange.endStr && a.endDate >= nextWeekRange.startStr)
        .map(a => a.projectId)
    ));
    return projects.filter(p => activeIds.includes(p.id));
  }, [allocations, currentUser.id, projects, nextWeekRange]);

  const stats = useMemo(() => {
    const selectedYear = 2026; // Fixed for this app context as per instructions/user
    const allowanceObj = leaveAllowances.find(a => a.year === selectedYear);
    const allowance = allowanceObj ? (
      (allowanceObj.base || 0) + 
      (allowanceObj.brought || 0) - 
      (allowanceObj.sold || 0) + 
      (allowanceObj.carryOver || 0)
    ) : 0;

    const calculateLeaveHoursForYear = (req: LeaveRequest, year: number): number => {
      const s = new Date(req.startDate);
      const e = new Date(req.endDate);
      const yStart = new Date(year, 0, 1);
      const yEnd = new Date(year, 11, 31, 23, 59, 59);

      if (e < yStart || s > yEnd) return 0;
      if (s >= yStart && e <= yEnd) return req.totalHours;

      const clampStart = s < yStart ? yStart : s;
      const clampEnd = e > yEnd ? yEnd : e;
      
      const totalWorkingDays = getWorkingDaysCount(new Date(req.startDate), new Date(req.endDate), currentUser.workingDays);
      const overlapWorkingDays = getWorkingDaysCount(clampStart, clampEnd, currentUser.workingDays);
      
      if (totalWorkingDays === 0) return 0;
      return (overlapWorkingDays / totalWorkingDays) * req.totalHours;
    };

    const takenHours = leaveRequests
      .filter(r => r.leaveType === 'Annual' && r.status === 'Approved')
      .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, selectedYear), 0);
    
    const pendingHours = leaveRequests
      .filter(r => r.leaveType === 'Annual' && r.status === 'Pending')
      .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, selectedYear), 0);

    const remainingLeave = Math.max(0, allowance - takenHours - pendingHours);

    return {
      hardwareCount: hardware.length,
      pendingLeave: leaveRequests.filter(l => l.status === 'Pending').length,
      remainingLeave: Math.round(remainingLeave * 10) / 10
    };
  }, [hardware, leaveRequests, leaveAllowances, currentUser.workingDays]);

  if (loading) return <LoadingScreen message="Loading your data..." />;

  return (
    <div className="space-y-6 animate-fade-in pb-20">
      {/* Profile Header - Enhanced for "Title in Blue" request */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xl shadow-gray-200/50 overflow-hidden relative">
        <div className="h-44 sm:h-48 bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 relative overflow-hidden">
          {/* Decorative patterns */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-from)_0%,_transparent_100%)] opacity-20"></div>
          <div className="absolute top-0 right-0 p-12 opacity-10">
            <User className="w-64 h-64 text-white -rotate-12 translate-x-32 -translate-y-32" />
          </div>
        </div>

        <div className="px-6 sm:px-10 pb-8 relative">
          <div className="relative flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-8 -mt-16 sm:-mt-20">
            {/* Clickable Avatar */}
            <div 
              className="w-32 h-32 sm:w-40 sm:h-40 shrink-0 bg-white rounded-[2rem] p-1.5 shadow-2xl relative group cursor-pointer overflow-hidden z-20"
              onClick={handleAvatarClick}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*"
                onChange={handleFileChange}
              />
              
              {currentUser.avatarUrl ? (
                <img src={currentUser.avatarUrl} alt={currentUser.fullName} className="w-full h-full rounded-[1.6rem] object-cover" />
              ) : (
                <div className="w-full h-full rounded-[1.6rem] bg-gray-50 flex items-center justify-center text-gray-300 border border-gray-100">
                  <User className="w-16 h-16" />
                </div>
              )}

              {/* Upload Overlay */}
              <div className="absolute inset-1.5 bg-black/50 rounded-[1.6rem] opacity-0 group-hover:opacity-100 transition-all flex flex-col items-center justify-center text-white backdrop-blur-[2px] z-10">
                <Upload className="w-6 h-6 mb-1" />
                <span className="text-[10px] font-black uppercase tracking-widest">Update Photo</span>
              </div>

              {/* Loading State */}
              {updatingAvatar && (
                <div className="absolute inset-1.5 bg-white/80 rounded-[1.6rem] flex items-center justify-center z-20">
                  <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                </div>
              )}
            </div>

            {/* Text container - Desktop */}
            <div className="hidden sm:flex flex-col h-40 justify-center w-full">
              {/* Name (Top half, above line) */}
              <div className="h-1/2 flex items-end pb-3">
                 <h1 className="text-4xl lg:text-5xl font-black text-white tracking-tight leading-none drop-shadow-md">
                   {currentUser.fullName}
                 </h1>
              </div>
              
              {/* Role/Team (Bottom half, below line) */}
              <div className="h-1/2 flex items-start pt-4">
                 <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                   <span className="text-lg font-black text-blue-600 bg-blue-50 px-4 py-1.5 rounded-xl border border-blue-100 shadow-sm">
                     {currentUser.jobTitle}
                   </span>
                   <span className="text-sm font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                     {userTeam?.name || 'Agencier'} Team
                   </span>
                 </div>
              </div>
            </div>

            {/* Text container - Mobile */}
            <div className="sm:hidden flex flex-col items-center text-center w-full pt-1">
              <h1 className="text-3xl font-black text-gray-900 tracking-tight leading-tight mb-3">
                {currentUser.fullName}
              </h1>
              <div className="flex flex-col items-center gap-2">
                <span className="text-sm font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-lg border border-blue-100">
                  {currentUser.jobTitle}
                </span>
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  {userTeam?.name || 'Agencier'} Team
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
            <div className="flex items-center gap-3 p-4 bg-gray-50/50 border border-gray-100/50 rounded-2xl hover:bg-gray-50 transition-colors">
              <div className="p-2 bg-white rounded-lg shadow-sm text-emerald-600">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Office</p>
                <p className="text-sm font-bold text-gray-900">
                  {userOffice ? `${userOffice.name}${userRegion ? `, ${userRegion.name}` : ''}` : 'Remote / HQ'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-gray-50/50 border border-gray-100/50 rounded-xl">
              <div className="p-2 bg-white rounded-lg shadow-sm text-amber-600">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Joined</p>
                <p className="text-sm font-bold text-gray-900">{new Date(currentUser.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-gray-50/50 border border-gray-100/50 rounded-xl">
              <div className="p-2 bg-white rounded-lg shadow-sm text-blue-600">
                <PieChart className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">ID</p>
                <p className="text-sm font-bold text-gray-900 font-mono tracking-tighter">{currentUser.id}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Quick View - cleaner cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none">Leave Balance</p>
            <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <p className="text-2xl font-black text-gray-900">{stats.remainingLeave}</p>
            <p className="text-xs font-bold text-gray-400">hours</p>
          </div>
          <p className="text-[10px] text-gray-500 mt-1 font-medium italic">Remaining for 2026</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none">Assets</p>
            <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
              <Monitor className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <p className="text-2xl font-black text-gray-900">{stats.hardwareCount}</p>
            <p className="text-xs font-bold text-gray-400">items</p>
          </div>
          <p className="text-[10px] text-gray-500 mt-1 font-medium italic">Assigned hardware</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none">Allocations</p>
            <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1">
            <p className="text-2xl font-black text-gray-900">{thisWeekProjects.length}</p>
            <p className="text-xs font-bold text-gray-400">projects</p>
          </div>
          <p className="text-[10px] text-gray-500 mt-1 font-medium italic">Active this week</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none">Status</p>
            <div className="p-1.5 bg-purple-50 text-purple-600 rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg font-black text-gray-900">Active</p>
          <p className="text-[10px] text-gray-500 mt-1 font-medium italic">Staff portal account</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content: Projects & Timeline */}
        <div className="lg:col-span-2 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section>
              <div className="flex items-center justify-between mb-3 px-1">
                <h2 className="text-sm font-black text-gray-900 flex items-center gap-2 uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-blue-600" />
                  This Week
                </h2>
              </div>
              <div className="space-y-3">
                {thisWeekProjects.length > 0 ? (
                  thisWeekProjects.map(project => {
                    const weeklyHours = getWeeklyHours(project.id, thisWeekRange.startStr, thisWeekRange.endStr);
                    if (weeklyHours === 0) return null;
                    return (
                      <Card 
                        key={project.id} 
                        className="hover:border-blue-200 hover:shadow-md transition-all group"
                        onClick={() => onNavigateToProject(project.id)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0" style={{ backgroundColor: project.color || '#3b82f6' }}>
                              {project.name.charAt(0)}
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-gray-900 group-hover:text-blue-600 transition-colors uppercase tracking-tight">{project.name}</h3>
                              <p className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded inline-block mt-0.5">
                                {weeklyHours}h
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-blue-600 transition-all translate-x-0 group-hover:translate-x-1" />
                        </div>
                      </Card>
                    );
                  })
                ) : (
                  <p className="text-xs text-gray-400 italic px-1">No bookings this week</p>
                )}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-3 px-1">
                <h2 className="text-sm font-black text-gray-900 flex items-center gap-2 uppercase tracking-wider">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  Next Week
                </h2>
              </div>
              <div className="space-y-3">
                {nextWeekProjects.length > 0 ? (
                  nextWeekProjects.map(project => {
                    const weeklyHours = getWeeklyHours(project.id, nextWeekRange.startStr, nextWeekRange.endStr);
                    if (weeklyHours === 0) return null;
                    return (
                      <Card 
                        key={project.id} 
                        className="hover:border-indigo-200 hover:shadow-md transition-all group"
                        onClick={() => onNavigateToProject(project.id)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0" style={{ backgroundColor: project.color || '#3b82f6' }}>
                              {project.name.charAt(0)}
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-gray-900 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">{project.name}</h3>
                              <p className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded inline-block mt-0.5">
                                {weeklyHours}h
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-600 transition-all translate-x-0 group-hover:translate-x-1" />
                        </div>
                      </Card>
                    );
                  })
                ) : (
                  <p className="text-xs text-gray-400 italic px-1">No bookings next week</p>
                )}
              </div>
            </section>
          </div>

          <section>
            <div className="flex items-center justify-between mb-4 px-1">
              <h2 className="text-sm font-black text-gray-900 flex items-center gap-2 uppercase tracking-wider">
                <History className="w-4 h-4 text-blue-600" />
                My Timeline
              </h2>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden h-[360px]">
              <ResourceTimeline 
                staff={[currentUser]}
                teams={teams.filter(t => t.id === currentUser.teamId)}
                allocations={allocations}
                projects={projects}
                leaves={leaveRequests}
                staffHistory={staffHistory}
                readOnly={true}
                onAllocationUpdate={async () => {}}
                onAllocationAdd={async () => {}}
                onAllocationDelete={async () => {}}
              />
            </div>
          </section>

          <div className="bg-blue-600 rounded-2xl p-6 text-white relative overflow-hidden shadow-lg shadow-blue-100">
            <div className="relative z-10">
              <h3 className="text-xl font-black mb-1">Need to book leave?</h3>
              <p className="text-blue-100 text-sm mb-4 max-w-md">Manage your annual leave requests and view your balance.</p>
              <button 
                onClick={onNavigateToLeave}
                className="px-5 py-2 bg-white text-blue-600 text-sm rounded-lg font-bold hover:bg-blue-50 transition-colors shadow-md"
              >
                Go to Leave Page
              </button>
            </div>
            <Calendar className="absolute -right-6 -bottom-6 w-48 h-48 text-white/10 rotate-12" />
          </div>
        </div>

        {/* Sidebar: Assets & Activity */}
        <div className="space-y-6">
          <section>
            <h2 className="text-sm font-black text-gray-900 mb-3 px-1 uppercase tracking-wider">My Assets</h2>
            <div className="space-y-2">
              {hardware.length > 0 ? (
                hardware.map(item => (
                  <Card key={item.id} className="p-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-gray-50 rounded-lg text-gray-400">
                        <Monitor className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-gray-900 truncate">{item.name}</h4>
                        <p className="text-[10px] text-gray-400 font-mono">{item.serialNumber}</p>
                      </div>
                      <Badge variant={item.condition === 'New' || item.condition === 'Good' ? 'emerald' : 'amber'}>
                        {item.condition}
                      </Badge>
                    </div>
                  </Card>
                ))
              ) : (
                <div className="p-4 bg-gray-50/50 border border-dashed border-gray-200 rounded-xl text-center text-xs text-gray-400 italic">
                  No assets assigned
                </div>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-black text-gray-900 mb-3 px-1 uppercase tracking-wider">Upcoming Leave</h2>
            <div className="space-y-2">
              {leaveRequests.filter(l => l.status === 'Approved' && new Date(l.startDate) > new Date()).length > 0 ? (
                leaveRequests
                  .filter(l => l.status === 'Approved' && new Date(l.startDate) > new Date())
                  .sort((a,b) => a.startDate.localeCompare(b.startDate))
                  .slice(0, 3)
                  .map(req => (
                    <Card key={req.id} className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">
                            {new Date(req.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} - {new Date(req.endDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                          </p>
                          <p className="text-[10px] text-gray-500 font-medium">{req.leaveType} • {req.totalHours}h</p>
                        </div>
                      </div>
                    </Card>
                  ))
              ) : (
                <div className="p-4 bg-gray-50/50 border border-dashed border-gray-200 rounded-xl text-center text-xs text-gray-400 italic">
                  No upcoming leave
                </div>
              )}
            </div>
          </section>

          {stats.pendingLeave > 0 && (
            <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-amber-900">{stats.pendingLeave} Leave Request{stats.pendingLeave > 1 ? 's' : ''} Pending</p>
                <p className="text-[10px] text-amber-700 font-medium">Awaiting manager approval.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
