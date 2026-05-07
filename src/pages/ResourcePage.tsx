
import React, { useState, useEffect, useMemo } from 'react';
import { dataService } from '../services/dataService';
import { Staff, Team, Allocation, Project, LeaveRequest, StaffHistory, Permission } from '../types';
import { ResourceTimeline } from '../components/Resources/ResourceTimeline';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';

interface ResourcePageProps {
  permissions?: Permission | null;
}

export const ResourcePage: React.FC<ResourcePageProps> = ({ permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const canManageResources = isAdmin || permissions?.access?.resources?.actions?.manage;
  const canModifyResources = isAdmin || permissions?.access?.resources?.actions?.modify;
  const canEditResources = isAdmin || permissions?.access?.resources?.actions?.edit;
  
  const isReadOnly = !canModifyResources && !canEditResources && !canManageResources;

  const [teams, setTeams] = useState<Team[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [staffHistory, setStaffHistory] = useState<StaffHistory[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const [t, a, p, l, sList, allAllowances, hAll] = await Promise.all([
      dataService.getTeams(),
      dataService.getAllocations(),
      dataService.getProjects(),
      dataService.getLeaveRequests(),
      dataService.getStaff(),
      dataService.getStaffAllowances(),
      dataService.getStaffHistory('all')
    ]);
    
    const sWithAllowances = sList.map(member => ({
        ...member,
        leaveAllowances: allAllowances.filter((al: any) => al.staffId === member.id)
    }));
    
    setTeams(t);
    setStaff(sWithAllowances);
    setStaffHistory(hAll);
    setAllocations(a);
    setProjects(p);
    setLeaveRequests(l);
    setLoading(false);
  };

  const handleUpdate = async (updated: Allocation) => {
    await dataService.updateAllocation(updated);
    setAllocations(prev => prev.map(a => a.id === updated.id ? updated : a));
  };

  const handleAdd = async (newAlloc: Allocation) => {
    await dataService.addAllocation(newAlloc);
    setAllocations(prev => [...prev, newAlloc]);
  };

  const handleDelete = async (id: string) => {
    try {
      await dataService.deleteAllocation(id);
      // Re-fetch data to ensure UI is in sync
      await fetchData();
    } catch (error) {
      console.error("Failed to delete allocation", error);
      alert("Failed to delete allocation. Please try again.");
    }
  };

  const filteredStaff = useMemo(() => {
    return staff.filter(s => !s.archived);
  }, [staff]);

  const filteredTeams = useMemo(() => {
    return teams.filter(t => !t.archived);
  }, [teams]);

  if (loading) return <LoadingScreen message="Loading resources..." />;

  return (
    <div className="h-full flex flex-col bg-white relative">
      <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Resource Planner</h2>
            <p className="text-gray-500 text-sm mt-1">Manage team allocation and capacity.</p>
          </div>
      </div>
      
      <div className="flex-1 overflow-hidden p-4">
        <ResourceTimeline 
          staff={filteredStaff}
          teams={filteredTeams}
          allocations={allocations}
          projects={projects}
          leaves={leaveRequests}
          staffHistory={staffHistory}
          onAllocationUpdate={handleUpdate}
          onAllocationAdd={handleAdd}
          onAllocationDelete={handleDelete}
          readOnly={isReadOnly}
        />
      </div>
    </div>
  );
};
