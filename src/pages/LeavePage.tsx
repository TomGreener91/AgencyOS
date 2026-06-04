
import React, { useState, useEffect, useMemo } from 'react';
import { PageLayout } from '../components/Shared/Layout/PageLayout';
import { Card } from '../components/Shared/UI/Card';
import { StatCard } from '../components/Shared/UI/StatCard';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { LeaveRequest, Staff, LeaveType, Team, Office, Permission } from '../types';
import { Calendar as CalendarIcon, Check, X, Plus, Edit2, Archive, PieChart, Clock, Shield, Filter, User, ChevronLeft, ChevronRight, BarChart3, Loader2 } from 'lucide-react';
import { PieChart as RePieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { Modal } from '../components/Shared/UI/Modal';
import { PageHeader } from '../components/Shared/UI/PageHeader';

interface LeavePageProps {
  currentUser: Staff;
  permissions: Permission | null;
}

const STANDARD_DAY_HOURS = 8;

export const LeavePage: React.FC<LeavePageProps> = ({ currentUser, permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const leaveAccess = permissions?.access?.leave;

  const canApprove = isAdmin || !!leaveAccess?.actions?.approve_everyone || !!leaveAccess?.actions?.approve_reports;
  const canRequest = !!leaveAccess?.actions?.request_own;
  const canEditOwn = !!leaveAccess?.actions?.edit_own;
  const canViewReports = !!leaveAccess?.actions?.view_reports || !!leaveAccess?.actions?.view_everyone;
  const canViewEveryone = !!leaveAccess?.actions?.view_everyone;
  const canManageAllowances = isAdmin || !!leaveAccess?.actions?.manage_allowances;
  const canViewDepartment = !!leaveAccess?.actions?.view_department;
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [activeTab, setActiveTab] = useState<'my_leave' | 'team_approvals' | 'all_leave' | 'balances'>('my_leave');
  
  const handleTabChange = (tab: 'my_leave' | 'team_approvals' | 'all_leave' | 'balances') => {
    setActiveTab(tab);
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  
  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null);

  // Filters (Admin)
  const [filterTeam, setFilterTeam] = useState<string>('all');
  const [filterOffice, setFilterOffice] = useState<string>('all');

  // Form State
  const [formData, setFormData] = useState<{
    startDate: string;
    endDate: string;
    leaveType: LeaveType;
    totalHours: number; // New field for hours
  }>({
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    leaveType: 'Annual',
    totalHours: STANDARD_DAY_HOURS
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const [reqs, st, tm, off, allAllowances] = await Promise.all([
        dataService.getLeaveRequests(), 
        dataService.getStaff(),
        dataService.getTeams(),
        dataService.getOffices(),
        dataService.getStaffAllowances()
    ]);

    // Merge leaveAllowances back into staff for UI compatibility
    const stWithAllowances = st.map(member => ({
        ...member,
        leaveAllowances: allAllowances.filter((a: any) => a.staffId === member.id)
    }));

    setRequests([...reqs].sort((a,b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()));
    setStaff(stWithAllowances);
    setTeams(tm);
    setOffices(off);
    setLoading(false);
  };

  // --- Logic Helpers ---

  const isWorkingDay = (date: Date): boolean => {
    const day = date.getDay();
    return day !== 0 && day !== 6;
  };

  const getWorkingDays = (startStr: string, endStr: string) => {
    let count = 0;
    let current = new Date(startStr);
    const end = new Date(endStr);
    while (current <= end) {
      if (isWorkingDay(current)) count++;
      current.setDate(current.getDate() + 1);
    }
    return count;
  };

  const calculateHoursEstimate = (startStr: string, endStr: string) => {
      const days = getWorkingDays(startStr, endStr);
      return days * STANDARD_DAY_HOURS;
  };

  // Calculate hours falling in a specific year for a request
  const calculateLeaveHoursForYear = (req: LeaveRequest, year: number): number => {
      const s = new Date(req.startDate);
      const e = new Date(req.endDate);
      const yStart = new Date(year, 0, 1);
      const yEnd = new Date(year, 11, 31, 23, 59, 59);

      // No overlap
      if (e < yStart || s > yEnd) return 0;

      // Fully inside
      if (s >= yStart && e <= yEnd) return req.totalHours;

      // Spans across years
      const clampStart = s < yStart ? yStart : s;
      const clampEnd = e > yEnd ? yEnd : e;
      
      const totalWorkingDays = getWorkingDays(req.startDate, req.endDate);
      const overlapWorkingDays = getWorkingDays(clampStart.toISOString().split('T')[0], clampEnd.toISOString().split('T')[0]);
      
      // Handle edge case where working days is 0 (e.g. weekend booking with manual hours)
      // Fallback to calendar days ratio
      if (totalWorkingDays === 0) {
          const totalCalendarDays = (e.getTime() - s.getTime()) / (1000 * 3600 * 24) + 1;
          const overlapCalendarDays = (clampEnd.getTime() - clampStart.getTime()) / (1000 * 3600 * 24) + 1;
          return (overlapCalendarDays / totalCalendarDays) * req.totalHours;
      }

      return (overlapWorkingDays / totalWorkingDays) * req.totalHours;
  };

  // --- Derived State ---

  const myLeaves = useMemo(() => {
      // Filter by current user AND check for overlap with selected year
      return requests.filter(r => {
          if (r.staffId !== currentUser.id) return false;
          const s = new Date(r.startDate);
          const e = new Date(r.endDate);
          const yStart = new Date(selectedYear, 0, 1);
          const yEnd = new Date(selectedYear, 11, 31, 23, 59, 59);
          return s <= yEnd && e >= yStart;
      });
  }, [requests, currentUser, selectedYear]);
  
  const teamLeaves = useMemo(() => {
      // If user has approve_everyone, they see all
      if (isAdmin || !!leaveAccess?.actions?.approve_everyone || !!leaveAccess?.actions?.view_everyone) {
          return requests;
      }

      // If they have view_reports/approve_reports, show people they manage
      if (!!leaveAccess?.actions?.view_reports || !!leaveAccess?.actions?.approve_reports) {
          return requests.filter(r => {
              const requester = staff.find(s => s.id === r.staffId);
              return requester?.lineManagerId === currentUser.id;
          });
      }

      // If they have view_department, show people in same team
      if (!!leaveAccess?.actions?.view_department) {
          return requests.filter(r => {
              const requester = staff.find(s => s.id === r.staffId);
              return requester?.teamId === currentUser.teamId;
          });
      }

      return [];
  }, [requests, staff, currentUser, leaveAccess, isAdmin]);

  const allLeavesFiltered = useMemo(() => {
      let filtered = requests.filter(r => {
          const s = new Date(r.startDate);
          const e = new Date(r.endDate);
          const yStart = new Date(selectedYear, 0, 1);
          const yEnd = new Date(selectedYear, 11, 31, 23, 59, 59);
          return s <= yEnd && e >= yStart;
      });

      if (filterTeam !== 'all') {
          filtered = filtered.filter(r => {
              const s = staff.find(st => st.id === r.staffId);
              return s?.teamId === filterTeam;
          });
      }
      if (filterOffice !== 'all') {
          filtered = filtered.filter(r => {
              const s = staff.find(st => st.id === r.staffId);
              return s?.officeId === filterOffice;
          });
      }
      return filtered;
  }, [requests, staff, filterTeam, filterOffice, selectedYear]);

  // Balances Calculation (Admin View)
  const staffBalances = useMemo(() => {
    let filteredStaff = staff.filter(s => !s.archived);

    if (filterTeam !== 'all') {
        filteredStaff = filteredStaff.filter(s => s.teamId === filterTeam);
    }
    if (filterOffice !== 'all') {
        filteredStaff = filteredStaff.filter(s => s.officeId === filterOffice);
    }

    return filteredStaff.map(s => {
        // Allowance for selected year
        const sAllowances = Array.isArray(s.leaveAllowances) ? s.leaveAllowances : [];
        const allowanceObj = sAllowances.find(a => a.year === selectedYear);
        const allowance = allowanceObj ? (
          (allowanceObj.base || 0) + 
          (allowanceObj.brought || 0) - 
          (allowanceObj.sold || 0) + 
          (allowanceObj.carryOver || 0)
        ) : 0;

        // Annual requests for this staff in this year (overlapping)
        const annualRequests = requests.filter(r => 
            r.staffId === s.id && 
            r.leaveType === 'Annual' && 
            r.status !== 'Rejected' &&
            calculateLeaveHoursForYear(r, selectedYear) > 0
        );

        const taken = annualRequests
            .filter(r => r.status === 'Approved')
            .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, selectedYear), 0);

        const pending = annualRequests
            .filter(r => r.status === 'Pending')
            .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, selectedYear), 0);

        const remaining = Math.max(0, allowance - taken - pending);

        return {
            id: s.id,
            name: s.fullName,
            teamId: s.teamId,
            officeId: s.officeId,
            stats: { 
                allowance, 
                taken: Math.round(taken * 10) / 10, 
                pending: Math.round(pending * 10) / 10, 
                remaining: Math.round(remaining * 10) / 10 
            }
        };
    }).sort((a,b) => a.name.localeCompare(b.name));
  }, [staff, requests, filterTeam, filterOffice, selectedYear]);

  // Stats Calculation (Annual Leave Only, in Hours) for Current User
  const stats = useMemo(() => {
      // Find allowance for selected year
      const myAllowances = Array.isArray(currentUser.leaveAllowances) ? currentUser.leaveAllowances : [];
      const allowanceObj = myAllowances.find(a => a.year === selectedYear);
      const allowance = allowanceObj ? (
        (allowanceObj.base || 0) + 
        (allowanceObj.brought || 0) - 
        (allowanceObj.sold || 0) + 
        (allowanceObj.carryOver || 0)
      ) : 0;
      
      const takenHours = myLeaves
        .filter(r => r.leaveType === 'Annual' && r.status === 'Approved')
        .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, selectedYear), 0);
      
      const pendingHours = myLeaves
        .filter(r => r.leaveType === 'Annual' && r.status === 'Pending')
        .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, selectedYear), 0);

      const remaining = Math.max(0, allowance - takenHours - pendingHours);

      return { 
          allowance, 
          takenHours: Math.round(takenHours * 10) / 10, 
          pendingHours: Math.round(pendingHours * 10) / 10, 
          remaining: Math.round(remaining * 10) / 10 
      };
  }, [myLeaves, currentUser, selectedYear]);

  const pieData = [
      { name: 'Taken', value: stats.takenHours, color: '#3b82f6' }, // Blue
      { name: 'Pending', value: stats.pendingHours, color: '#f59e0b' }, // Amber
      { name: 'Remaining', value: stats.remaining, color: '#e5e7eb' }, // Gray
  ];

  // --- Handlers ---

  const handleOpenModal = (leave?: LeaveRequest) => {
    if (leave) {
      setEditingLeave(leave);
      setFormData({
        startDate: leave.startDate,
        endDate: leave.endDate,
        leaveType: leave.leaveType,
        totalHours: leave.totalHours
      });
    } else {
      setEditingLeave(null);
      setFormData({
        startDate: new Date().toISOString().split('T')[0],
        endDate: new Date().toISOString().split('T')[0],
        leaveType: 'Annual',
        totalHours: STANDARD_DAY_HOURS
      });
    }
    setIsModalOpen(true);
  };

  const handleDateChange = (field: 'startDate' | 'endDate', value: string) => {
      const newForm = { ...formData, [field]: value };
      const estimated = calculateHoursEstimate(newForm.startDate, newForm.endDate);
      newForm.totalHours = estimated;
      setFormData(newForm);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessing) return;
    setIsProcessing(true);
    
    try {
        // Check limit if Annual
        if (formData.leaveType === 'Annual') {
            const reqStart = new Date(formData.startDate);
            const reqEnd = new Date(formData.endDate);
            const startYear = reqStart.getFullYear();
            const endYear = reqEnd.getFullYear();
            
            // Simple check for the start year allowance (approximate for simplicity in validation)
            // A more rigorous check would split the request and check both years' leaveAllowances if spanning.
            // For now, we warn based on the year of the start date.
            const myAllowances = Array.isArray(currentUser.leaveAllowances) ? currentUser.leaveAllowances : [];
            const allowanceObj = myAllowances.find(a => a.year === startYear);
            const yearAllowance = allowanceObj ? (
              (allowanceObj.base || 0) + 
              (allowanceObj.brought || 0) - 
              (allowanceObj.sold || 0) + 
              (allowanceObj.carryOver || 0)
            ) : 0;
            
            const existingUsage = requests
                .filter(r => r.staffId === currentUser.id && r.leaveType === 'Annual' && r.id !== editingLeave?.id && r.status !== 'Rejected')
                .reduce((sum, r) => sum + calculateLeaveHoursForYear(r, startYear), 0);

            const newRequestHoursInStartYear = calculateLeaveHoursForYear({
                ...formData, 
                id: 'temp', 
                staffId: currentUser.id, 
                status: 'Pending'
            } as LeaveRequest, startYear);

            if (existingUsage + newRequestHoursInStartYear > yearAllowance) {
                // Ignore the confirm, just show a warning in console
                console.warn(`Warning: This request (${newRequestHoursInStartYear} hrs in ${startYear}) exceeds your remaining allowance for ${startYear}.`);
            }
        }

        if (editingLeave) {
            const updated: LeaveRequest = { ...editingLeave, ...formData };
            await dataService.updateLeaveRequest(updated);
        } else {
            const newLeave: LeaveRequest = {
                id: `lv_${Date.now()}`,
                staffId: currentUser.id,
                status: 'Pending', 
                ...formData
            };
            await dataService.addLeaveRequest(newLeave);
        }
        await fetchData();
        setIsModalOpen(false);
    } catch (error) {
        console.error("Failed to save", error);
        alert("Failed to save leave request. Please try again.");
    } finally {
        setIsProcessing(false);
    }
  };

  const handleStatusUpdate = async (req: LeaveRequest, newStatus: 'Approved' | 'Rejected') => {
      if (isProcessing) return;
      setIsProcessing(true);
      try {
          const updated = { ...req, status: newStatus };
          await dataService.updateLeaveRequest(updated);
          await fetchData();
      } catch (error) {
          console.error("Failed to update status", error);
          alert("Failed to update leave status. Please try again.");
      } finally {
          setIsProcessing(false);
      }
  };

  const handleDelete = async (id: string) => {
      if (isProcessing) return;
      setIsProcessing(true);
      try {
          await dataService.deleteLeaveRequest(id);
          await fetchData();
          setIsModalOpen(false);
      } catch (error) {
          console.error("Failed to delete", error);
      } finally {
          setIsProcessing(false);
      }
  };

  const pendingApprovalCount = teamLeaves.filter(r => r.status === 'Pending').length;

  if (loading) return <LoadingScreen message="Loading leave data..." />;

  return (
    <PageLayout
      header={
        <div className="space-y-4">
          <PageHeader 
            title="Leave Dashboard"
            description="Manage your holidays and team absence."
            actions={
              <div className="flex items-center bg-white border border-gray-200 rounded-lg p-2 shadow-sm w-full sm:w-auto">
                <CalendarIcon className="w-4 h-4 text-gray-400 mr-2 shrink-0" />
                <select 
                  className="bg-transparent border-none text-sm font-bold text-gray-800 focus:ring-0 cursor-pointer py-0 pr-8"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                >
                  {[...Array(5)].map((_, i) => {
                    const year = new Date().getFullYear() - 2 + i;
                    return <option key={year} value={year}>{year}</option>
                  })}
                </select>
              </div>
            }
          />
        </div>
      }
    >
      {/* Header & Dashboard Stats */}
      <div className="flex flex-col md:flex-row justify-between items-start gap-6">
          <div className="flex-1 w-full">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                  <StatCard
                      color="blue"
                      variant="horizontal"
                      icon={PieChart}
                      title="Hours Remaining"
                      value={`${stats.remaining}h`}
                  />
                  <StatCard
                      color="green"
                      variant="horizontal"
                      icon={CalendarIcon}
                      title="Hours Approved"
                      value={`${stats.takenHours}h`}
                  />
                  <StatCard
                      color="amber"
                      variant="horizontal"
                      icon={Clock}
                      title="Hours Pending"
                      value={`${stats.pendingHours}h`}
                  />
              </div>
          </div>

          {/* Visualization */}
          <Card className="w-full md:w-80 h-48 flex items-center justify-center relative">
              <ResponsiveContainer width="100%" height="100%">
                  <RePieChart>
                      <Pie
                          data={pieData}
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                      >
                          {pieData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip formatter={(val) => `${val}h`} />
                  </RePieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-bold text-gray-900">{stats.allowance}h</span>
                  <span className="text-xs text-gray-500">Allowance {selectedYear}</span>
              </div>
          </Card>
      </div>

      {/* Tabs Navigation */}
      <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8 overflow-x-auto">
              <button
                  onClick={() => handleTabChange('my_leave')}
                  className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center ${activeTab === 'my_leave' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              >
                  <User className="w-4 h-4 mr-2" /> My Leave
              </button>
              
               <button
                  onClick={() => handleTabChange('team_approvals')}
                  className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center ${activeTab === 'team_approvals' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              >
                  <Check className="w-4 h-4 mr-2" /> 
                  {canApprove ? 'Approvals' : 'Team Access'}
                  {pendingApprovalCount > 0 && (
                      <span className="ml-2 bg-red-100 text-red-600 py-0.5 px-2 rounded-full text-xs">{pendingApprovalCount}</span>
                  )}
              </button>

              {(canViewEveryone || canManageAllowances) && (
                  <>
                    <button
                        onClick={() => handleTabChange('all_leave')}
                        className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center ${activeTab === 'all_leave' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                    >
                        <Shield className="w-4 h-4 mr-2" /> All Requests
                    </button>
                    <button
                        onClick={() => handleTabChange('balances')}
                        className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center ${activeTab === 'balances' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                    >
                        <BarChart3 className="w-4 h-4 mr-2" /> Balances
                    </button>
                  </>
              )}
          </nav>
      </div>

      {/* --- Tab Content: My Leave --- */}
      {activeTab === 'my_leave' && (
          <div className="space-y-4">
              <div className="flex justify-end">
                  {canRequest && (
                    <button onClick={() => handleOpenModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center shadow-sm">
                        <Plus className="w-4 h-4 mr-2" /> Request Leave
                    </button>
                  )}
              </div>
              <div className="space-y-3">
                  {myLeaves.map(req => {
                      const hoursInYear = calculateLeaveHoursForYear(req, selectedYear);
                      // If it spans, show the part relevant to this year or just total?
                      // Showing total hours but maybe a note if it spans?
                      // Let's show "X hours (Y in 2025)" if different.
                      const isSplit = hoursInYear !== req.totalHours;
                      
                      return (
                      <div key={req.id} className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-4">
                          <div className="flex items-center gap-4 w-full sm:w-auto">
                              <div className={`p-3 rounded-lg ${req.leaveType === 'Sick' ? 'bg-red-50 text-red-600' : req.leaveType === 'Annual' ? 'bg-blue-50 text-blue-600' : req.leaveType === 'Bank Holiday' ? 'bg-indigo-50 text-indigo-600' : req.leaveType === 'Unpaid' ? 'bg-gray-100 text-gray-600' : 'bg-purple-50 text-purple-600'}`}>
                                  <CalendarIcon className="w-5 h-5" />
                              </div>
                              <div>
                                  <h4 className="font-bold text-gray-900">{req.leaveType} Leave</h4>
                                  <p className="text-sm text-gray-500">
                                      {new Date(req.startDate).toLocaleDateString()} - {new Date(req.endDate).toLocaleDateString()} 
                                      <span className="ml-2 font-medium text-gray-900">
                                          ({req.totalHours}h{isSplit ? `, ${Math.round(hoursInYear)}h in ${selectedYear}` : ''})
                                      </span>
                                  </p>
                              </div>
                          </div>
                          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                              <Badge variant={req.status === 'Approved' ? 'success' : req.status === 'Rejected' ? 'danger' : 'warning'}>{req.status}</Badge>
                              {canEditOwn && (
                                <button onClick={() => handleOpenModal(req)} className="text-gray-400 hover:text-blue-600">
                                    <Edit2 className="w-4 h-4" />
                                </button>
                              )}
                          </div>
                      </div>
                  )})}
                  {myLeaves.length === 0 && <div className="text-center py-8 text-gray-400 italic">No leave history found for {selectedYear}.</div>}
              </div>
          </div>
      )}

      {/* --- Tab Content: Team Approvals --- */}
      {activeTab === 'team_approvals' && (
          <div className="space-y-4">
              <p className="text-sm text-gray-500">
                  {canApprove 
                    ? 'Manage leave requests for the entire organization.' 
                    : 'Manage leave requests for staff you line manage.'}
              </p>
              {teamLeaves.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 italic bg-gray-50 rounded-lg">No requests to review.</div>
              ) : (
                  <div className="space-y-3">
                      {teamLeaves.map(req => {
                          const requester = staff.find(s => s.id === req.staffId);
                          const isSelf = requester?.id === currentUser.id;
                          return (
                              <div key={req.id} className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                  <div className="flex items-center gap-4">
                                      <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600">
                                          {requester?.fullName.slice(0,2).toUpperCase()}
                                      </div>
                                      <div>
                                          <h4 className="font-bold text-gray-900">{requester?.fullName} {isSelf && '(You)'}</h4>
                                          <div className="text-sm text-gray-500 flex gap-2">
                                              <span className="font-medium text-blue-600">{req.leaveType}</span>
                                              <span>•</span>
                                              <span>{new Date(req.startDate).toLocaleDateString()} - {new Date(req.endDate).toLocaleDateString()}</span>
                                              <span className="font-bold text-gray-900">({req.totalHours} hrs)</span>
                                          </div>
                                      </div>
                                  </div>
                                  
                                  {req.status === 'Pending' ? (
                                      <div className="flex gap-2">
                                          {(isAdmin || !!leaveAccess?.actions?.approve_everyone || (!!leaveAccess?.actions?.approve_reports && requester?.lineManagerId === currentUser.id)) && (
                                              <>
                                                <button onClick={() => handleStatusUpdate(req, 'Approved')} disabled={isProcessing} className={`bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 px-3 py-1.5 rounded-lg text-sm font-medium flex items-center ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}>
                                                    <Check className="w-4 h-4 mr-1" /> Approve
                                                </button>
                                                <button onClick={() => handleStatusUpdate(req, 'Rejected')} disabled={isProcessing} className={`bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 px-3 py-1.5 rounded-lg text-sm font-medium flex items-center ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}>
                                                    <X className="w-4 h-4 mr-1" /> Reject
                                                </button>
                                              </>
                                          )}
                                      </div>
                                  ) : (
                                      <Badge variant={req.status === 'Approved' ? 'success' : 'danger'}>{req.status}</Badge>
                                  )}
                              </div>
                          );
                      })}
                  </div>
              )}
          </div>
      )}

      {/* --- Tab Content: All Leave (Admin) --- */}
      {(activeTab === 'all_leave' || activeTab === 'balances') && (
          <div className="space-y-4">
              <div className="flex gap-2 mb-4 bg-white p-2 rounded-lg border border-gray-200 shadow-sm">
                  <div className="flex items-center px-2 text-gray-500"><Filter className="w-4 h-4 mr-2" /> Filters:</div>
                  <select className="border-none text-sm font-medium focus:ring-0 cursor-pointer text-gray-700 bg-transparent" value={filterTeam} onChange={e => setFilterTeam(e.target.value)}>
                      <option value="all">All Teams</option>
                      {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <div className="w-px h-6 bg-gray-200 mx-2"></div>
                  <select className="border-none text-sm font-medium focus:ring-0 cursor-pointer text-gray-700 bg-transparent" value={filterOffice} onChange={e => setFilterOffice(e.target.value)}>
                      <option value="all">All Offices</option>
                      {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
              </div>

              {/* VIEW: REQUESTS TABLE */}
              {activeTab === 'all_leave' && (
                <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Staff</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Dates</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Status</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {allLeavesFiltered.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="px-6 py-8 text-center text-gray-500 italic">No leave requests found for {selectedYear}.</td>
                                </tr>
                            ) : (
                                allLeavesFiltered.map(req => {
                                    const s = staff.find(st => st.id === req.staffId);
                                    const hoursInYear = calculateLeaveHoursForYear(req, selectedYear);
                                    
                                    return (
                                        <tr key={req.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{s?.fullName || 'Unknown'}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{req.leaveType}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {new Date(req.startDate).toLocaleDateString()} - {new Date(req.endDate).toLocaleDateString()} 
                                                <span className="text-gray-400 text-xs ml-1">
                                                    (Total: {req.totalHours}h{hoursInYear !== req.totalHours ? `, ${selectedYear}: ${Math.round(hoursInYear)}h` : ''})
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right">
                                                <Badge variant={req.status === 'Approved' ? 'success' : req.status === 'Rejected' ? 'danger' : 'warning'}>{req.status}</Badge>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
              )}

              {/* VIEW: BALANCES TABLE */}
              {activeTab === 'balances' && (
                <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Team</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Used (Hrs)</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Pending (Hrs)</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Remaining</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {staffBalances.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center text-gray-500 italic">No employees found.</td>
                                </tr>
                            ) : (
                                staffBalances.map(sb => {
                                    const teamName = teams.find(t => t.id === sb.teamId)?.name || 'Unassigned';
                                    return (
                                        <tr key={sb.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{sb.name}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{teamName}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-blue-600">{sb.stats.taken}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-amber-600">{sb.stats.pending}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right">
                                                <div className="flex items-center justify-end">
                                                    <span className={`text-sm font-bold mr-2 ${sb.stats.remaining < 40 ? 'text-red-600' : 'text-green-700'}`}>
                                                        {sb.stats.remaining}h
                                                    </span>
                                                    <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                                        <div 
                                                            className={`h-full ${sb.stats.remaining < 40 ? 'bg-red-500' : 'bg-green-500'}`} 
                                                            style={{ width: `${Math.min((sb.stats.remaining / (sb.stats.allowance || 1)) * 100, 100)}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
              )}
          </div>
      )}      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingLeave ? 'Edit Leave Request' : 'New Leave Request'}
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-between items-center w-full">
              {editingLeave ? (
                  <button 
                    type="button" 
                    onClick={() => handleDelete(editingLeave.id)} 
                    disabled={isProcessing}
                    className={`text-red-500 hover:text-red-700 text-[10px] font-black uppercase tracking-widest flex items-center transition-colors px-2 ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                      {isProcessing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Archive className="w-4 h-4 mr-2" />} Withdraw
                  </button>
              ) : <div></div>}
              <div className="flex gap-4">
                  <button 
                    type="button" 
                    onClick={() => setIsModalOpen(false)} 
                    disabled={isProcessing}
                    className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
                  >
                    Cancel
                  </button>
                  <button 
                    form="leave-request-form"
                    type="submit" 
                    disabled={isProcessing}
                    className={`px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold uppercase tracking-widest text-[10px] shadow-xl shadow-blue-100 transition-all ${isProcessing ? 'opacity-50 cursor-not-allowed' : 'hover:bg-blue-700'}`}
                  >
                      {isProcessing ? 'Saving...' : (editingLeave ? 'Update Request' : 'Submit Request')}
                  </button>
              </div>
          </div>
        }
      >
          <form id="leave-request-form" onSubmit={handleSave} className="space-y-6">
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Leave Category</label>
                  <select 
                    className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
                    value={formData.leaveType} 
                    onChange={e => setFormData({...formData, leaveType: e.target.value as LeaveType})}
                  >
                      <option value="Annual">Annual Leave (Deducts from Allowance)</option>
                      <option value="Sick">Sick Leave</option>
                      <option value="Compassionate">Compassionate</option>
                      <option value="Bank Holiday">Bank Holiday</option>
                      <option value="Unpaid">Unpaid Leave</option>
                  </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Start Date</label>
                      <div className="relative">
                        <CalendarIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input 
                          required 
                          type="date" 
                          className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
                          value={formData.startDate} 
                          onChange={e => handleDateChange('startDate', e.target.value)} 
                        />
                      </div>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">End Date</label>
                      <div className="relative">
                        <CalendarIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input 
                          required 
                          type="date" 
                          className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
                          value={formData.endDate} 
                          onChange={e => handleDateChange('endDate', e.target.value)} 
                        />
                      </div>
                  </div>
              </div>
              
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Total Hours to Deduct</label>
                  <div className="relative">
                    <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input 
                        type="number" 
                        step="0.5" 
                        className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-black text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                        value={formData.totalHours} 
                        onChange={e => setFormData({...formData, totalHours: parseFloat(e.target.value)})}
                    />
                  </div>
                  <p className="text-[10px] font-bold text-gray-400 mt-2 uppercase tracking-tight">Auto-calculated using 8h working days. Adjust if needed.</p>
              </div>

              {formData.leaveType === 'Annual' && (
                  <div className="bg-blue-600 p-4 rounded-2xl shadow-xl shadow-blue-100 flex items-center justify-between">
                      <div className="text-white">
                        <div className="text-[10px] font-black uppercase tracking-widest opacity-80">Request Impact</div>
                        <div className="text-xl font-black">{formData.totalHours}h</div>
                      </div>
                      <div className="text-right text-white border-l border-blue-400 pl-4">
                        <div className="text-[10px] font-black uppercase tracking-widest opacity-80">Remaining</div>
                        <div className="text-xl font-black">{stats.remaining}h</div>
                      </div>
                  </div>
              )}
          </form>
      </Modal>
    </PageLayout>
  );
};
