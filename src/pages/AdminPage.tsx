
import React, { useState, useEffect, useMemo } from 'react';
import { dataService } from '../services/dataService';
import { Staff, Team, StaffHistory, StaffRole, RateBand, Region, Office, LeaveAllowance, Permission, PermissionId, SystemPermission, PermissionAction, PageAccess } from '../types';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { Plus, Edit2, User, Users, PoundSterling, Activity, Calendar, Tag, Archive, MapPin, Globe, Minus, Database, Settings, ShieldCheck, AlertTriangle, Eye, EyeOff, ArchiveRestore, RefreshCcw, UserMinus, X, LayoutGrid, Check } from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { Modal } from '../components/Shared/UI/Modal';
import { StaffFinancialConfig } from '../services/types';
import firebaseConfig from '../../firebase-applet-config.json';
import { getAdminAuth } from '../lib/firebase';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';

type Tab = 'teams' | 'staff' | 'locations' | 'roles' | 'sectors' | 'permissions';

export const SYSTEM_MODULES: SystemPermission[] = [
  { id: 'dashboard', label: 'Dashboard', availableActions: ['view'] },
  { id: 'my_data', label: 'My Data', availableActions: ['view', 'edit_avatar'] },
  { 
    id: 'crm', 
    label: 'CRM / Client List', 
    availableActions: ['view', 'view_details', 'create_client', 'edit_client', 'archive_client', 'manage_contacts'] 
  },
  { 
    id: 'engagements', 
    label: 'Engagements', 
    availableActions: ['view', 'create', 'edit', 'delete'] 
  },
  { 
    id: 'projects', 
    label: 'Projects & Quotes', 
    availableActions: [
      'view', 
      'create_project', 
      'edit_project', 
      'view_financials', 
      'create_quote', 
      'approve_quote', 
      'manage_templates'
    ] 
  },
  { 
    id: 'resources', 
    label: 'Resourcing', 
    availableActions: ['view', 'manage_allocations', 'view_financial_impact'] 
  },
  { 
    id: 'hardware', 
    label: 'Hardware Inventory', 
    availableActions: ['view', 'allocate', 'manage_inventory', 'checkout', 'checkin'] 
  },
  { 
    id: 'leave', 
    label: 'Leave Management', 
    availableActions: [
      'view_own', 
      'request_own', 
      'edit_own', 
      'view_reports', 
      'approve_reports', 
      'view_department', 
      'view_everyone', 
      'approve_everyone', 
      'manage_allowances'
    ] 
  },
  { 
    id: 'admin', 
    label: 'System Admin', 
    availableActions: [
      'view', 
      'manage_teams', 
      'manage_staff', 
      'manage_locations', 
      'manage_roles', 
      'manage_permissions', 
      'manage_sectors'
    ] 
  },
];

const ACTION_LABELS: Record<string, string> = {
  view: 'Basic View Access',
  // My Data
  edit_avatar: 'Update Profile Photo',
  // CRM
  view_details: 'View Contact Details & Notes',
  create_client: 'Create New Client',
  edit_client: 'Edit Client Master Data',
  archive_client: 'Archive Clients',
  manage_contacts: 'Manage Key Contacts',
  // Engagements
  create: 'Log New Engagement',
  edit: 'Edit History',
  delete: 'Remove Entries',
  // Projects
  create_project: 'Create Projects',
  edit_project: 'Edit Project Settings',
  view_financials: 'View Budgets & GP',
  create_quote: 'Build Quotes',
  approve_quote: 'Approve & Send Quotes',
  manage_templates: 'Edit Quote Templates',
  // Resources
  manage_allocations: 'CRUD Allocations',
  view_financial_impact: 'View Financial Impact (GP/Profit)',
  // Hardware
  allocate: 'Assign Hardware to Staff',
  manage_inventory: 'CRUD Hardware Inventory',
  checkout: 'Check Out Hardware',
  checkin: 'Check In Hardware',
  // Leave
  view_own: 'View Personal Balance',
  request_own: 'Submit Own Leave',
  edit_own: 'Modify Own Pending Leave',
  view_reports: 'View Line Management Reports',
  approve_reports: 'Approve Line Management Reports',
  view_department: 'View Same Team Leave',
  view_everyone: 'View All Agency Leave',
  approve_everyone: 'Approve Anyone\'s Leave',
  manage_allowances: 'Adjust Staff Leave Buffers',
  // Admin
  manage_teams: 'Manage Teams',
  manage_staff: 'Manage Staff Members',
  manage_locations: 'Manage Regions & Offices',
  manage_roles: 'Manage Job Titles & Rates',
  manage_permissions: 'Manage Permission Sets',
  manage_sectors: 'Manage Sectors',
};

const WORKING_DAYS = [
  { id: 1, label: 'M' },
  { id: 2, label: 'T' },
  { id: 3, label: 'W' },
  { id: 4, label: 'T' },
  { id: 5, label: 'F' },
];

const BANDS: RateBand[] = ['Junior', 'Mid', 'Senior', 'Director'];

interface AdminPageProps {
  userPermissions?: Permission | null;
}

export const AdminPage: React.FC<AdminPageProps> = ({ userPermissions }) => {
  const isAdmin = userPermissions?.id === 'perm_admin';
  const canManageAdmin = isAdmin || userPermissions?.access?.admin?.actions?.manage;

  const [activeTab, setActiveTab] = useState<Tab>('teams');
  const [teams, setTeams] = useState<Team[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [history, setHistory] = useState<StaffHistory[]>([]);
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [sectors, setSectors] = useState<import('../types').Sector[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  // Modals
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isSectorModalOpen, setIsSectorModalOpen] = useState(false);
  const [isPermissionModalOpen, setIsPermissionModalOpen] = useState(false);
  
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [editingRole, setEditingRole] = useState<StaffRole | null>(null);
  const [editingLocation, setEditingLocation] = useState<{ id: string, type: 'region' | 'office' } | null>(null);
  const [editingSector, setEditingSector] = useState<import('../types').Sector | null>(null);
  const [editingPermission, setEditingPermission] = useState<Permission | null>(null);
  const [selectedModuleId, setSelectedModuleId] = useState<PermissionId>(SYSTEM_MODULES[0].id);

  // Form State - Team
  const [teamForm, setTeamForm] = useState<Partial<Team>>({});
  
  // Form State - Staff
  const [staffForm, setStaffForm] = useState<Partial<Staff>>({});
  const [staffPassword, setStaffPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [staffConfigForm, setStaffConfigForm] = useState<StaffFinancialConfig>({
    hourlyRate: 0,
    weeklyCapacity: 40,
    targetUtilization: 0.8
  });

  // Form State - Role
  const [roleForm, setRoleForm] = useState<{
    roleName: string;
    band: RateBand;
    hourlyRate: number;
  }>({
    roleName: '',
    band: 'Mid',
    hourlyRate: 0
  });

  // Form State - Location (Region/Office)
  const [locType, setLocType] = useState<'region' | 'office'>('region');
  const [locForm, setLocForm] = useState({ name: '', regionId: '' });

  // Form State - Sector
  const [sectorForm, setSectorForm] = useState({ name: '' });
  const [sectorError, setSectorError] = useState<string | null>(null);

  // Form State - Permission
  const [permissionForm, setPermissionForm] = useState<Partial<Permission>>({});
  const [permissionError, setPermissionError] = useState<string | null>(null);

  // Error States
  const [teamError, setTeamError] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [locError, setLocError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [t, s, r, reg, off, sec, p, allAllowances] = await Promise.all([
      dataService.getTeams(),
      dataService.getStaff(),
      dataService.getRoles(new Date().toISOString()),
      dataService.getRegions(),
      dataService.getOffices(),
      dataService.getSectors(),
      dataService.getPermissions(),
      dataService.getStaffAllowances()
    ]);
    
    // Merge leaveAllowances back into staff
    const staffWithAllowances = s.map(member => ({
        ...member,
        leaveAllowances: allAllowances.filter((a: any) => a.staffId === member.id)
    }));
    
    // Fetch individual staff history
    const histories = await Promise.all(staffWithAllowances.map(staff => dataService.getStaffHistory(staff.id)));
    
    setTeams(t);
    setStaff(staffWithAllowances);
    setHistory(histories.flat());
    setRoles(r);
    setRegions(reg);
    setOffices(off);
    setSectors(sec);
    setPermissions(p);
    setLoading(false);
  };

  // --- Helper to get latest config for staff ---
  const getLatestConfig = (staffId: string): StaffFinancialConfig => {
    const staffHist = history.filter(h => h.staffId === staffId);
    const today = new Date();
    // Sort descending by date
    const sorted = staffHist.sort((a,b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime());
    // Find first one <= today
    const current = sorted.find(h => new Date(h.effectiveDate) <= today);
    
    if (current) {
      return {
        hourlyRate: current.hourlyRate,
        weeklyCapacity: current.weeklyCapacity,
        targetUtilization: current.targetUtilization
      };
    }
    return { hourlyRate: 0, weeklyCapacity: 40, targetUtilization: 0.8 }; // Default
  };

  // --- Handlers ---

  const handleOpenTeamModal = (team?: Team) => {
    setTeamError(null);
    if (team) {
      setEditingTeam(team);
      setTeamForm({ ...team });
    } else {
      setEditingTeam(null);
      setTeamForm({ name: '' });
    }
    setIsTeamModalOpen(true);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing || !teamForm.name) return;
    setProcessing(true);
    setTeamError(null);

    try {
      if (editingTeam) {
        const updated = { ...editingTeam, ...teamForm, archived: false } as Team;
        await dataService.updateTeam(updated);
      } else {
        const lowerName = teamForm.name?.toLowerCase() || '';
        const existing = teams.find(t => t.name?.toLowerCase() === lowerName);
        
        if (existing) {
          if (existing.archived) {
              await dataService.updateTeam({ ...existing, archived: false });
          } else {
              setTeamError("A team with this name already exists.");
              setProcessing(false);
              return;
          }
        } else {
            const newTeam = { id: `team_${Date.now()}`, ...teamForm, archived: false } as Team;
            await dataService.addTeam(newTeam);
        }
      }
      setIsTeamModalOpen(false);
      fetchData();
    } catch (err: any) {
      setTeamError(err.message || "Failed to save team");
    } finally {
      setProcessing(false);
    }
  };

  const handleArchiveTeam = async (team: Team) => {
    if (processing) return;
    const isArchiving = !team.archived;
    // Removed blocking window.confirm
    
    setProcessing(true);
    try {
      if (isArchiving) {
        await dataService.deleteTeam(team.id);
      } else {
        await dataService.updateTeam({ ...team, archived: false });
      }
      await fetchData();
    } catch (e: any) {
        console.error("Archive failed", e);
        // Alert replaced with console log or simple status update
    } finally {
      setProcessing(false);
    }
  };

  const handleRemoveFromTeam = async (member: Staff) => {
    // Removed window.confirm due to sandbox restrictions
    const updated = { ...member, teamId: '' };
    const config = getLatestConfig(member.id);
    await dataService.updateStaff(updated, config);
    fetchData();
  };

  const handleAddToTeam = async (memberId: string) => {
    if (!editingTeam) return;
    const member = staff.find(s => s.id === memberId);
    if (!member) return;
    
    const updated = { ...member, teamId: editingTeam.id };
    const config = getLatestConfig(member.id);
    await dataService.updateStaff(updated, config);
    fetchData();
  };

  const handleOpenStaffModal = (member?: Staff) => {
    setStaffError(null);
    if (member) {
      setEditingStaff(member);
      setStaffForm({ ...member, permissionIds: member.permissionIds || [] });
      setStaffConfigForm(getLatestConfig(member.id));
    } else {
      setEditingStaff(null);
      setStaffPassword('');
      setShowPassword(false);
      // Default new staff
      setStaffForm({ 
        fullName: '', 
        email: '', 
        jobTitle: '', 
        teamId: teams[0]?.id || '',
        officeId: offices[0]?.id || '',
        workingDays: [1, 2, 3, 4, 5],
        leaveAllowances: [{ year: new Date().getFullYear(), base: 200, brought: 0, sold: 0, carryOver: 0 }], // Default 200h (25d)
        permissionIds: [permissions.find(r => r.name?.toLowerCase()?.includes('user'))?.id || permissions[0]?.id || ''],
        archived: false,
        startDate: new Date().toISOString().split('T')[0]
      });
      setStaffConfigForm({ hourlyRate: 50, weeklyCapacity: 40, targetUtilization: 0.8 });
    }
    setIsStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing || !staffForm.email) return;
    setProcessing(true);
    setStaffError(null);
    try {
      if (editingStaff) {
        const updatedStaff = { ...editingStaff, ...staffForm } as Staff;
        await dataService.updateStaff(updatedStaff, staffConfigForm);
      } else {
        const lowerEmail = staffForm.email?.toLowerCase() || '';
        const existing = staff.find(s => s.email?.toLowerCase() === lowerEmail);
        
        if (existing) {
          if (existing.archived) {
            await dataService.updateStaff({ ...existing, ...staffForm, archived: false, endDate: undefined } as Staff, staffConfigForm);
          } else {
            setStaffError("A staff member with this email already exists.");
            setProcessing(false);
            return;
          }
        } else {
          // 1. Create Auth User if password is provided
          let authId = `st_${Date.now()}`;
          
          if (staffPassword && staffForm.email) {
            try {
              const adminAuth = getAdminAuth();
              const userCred = await createUserWithEmailAndPassword(adminAuth, staffForm.email, staffPassword);
              authId = userCred.user.uid;
              await updateProfile(userCred.user, { displayName: staffForm.fullName });
              await adminAuth.signOut();
            } catch (authError: any) {
              console.error("Auth creation failed", authError);
              // Not a hard error for the DB record
            }
          }

          const newStaff = { id: authId, ...staffForm } as Staff;
          await dataService.addStaff(newStaff, staffConfigForm);
        }
      }
      setIsStaffModalOpen(false);
      setStaffPassword('');
      fetchData();
    } catch (saveError: any) {
      setStaffError(saveError.message || "Failed to save staff");
    } finally {
      setProcessing(false);
    }
  };

  const handleArchiveStaff = async (member: Staff) => {
      if (processing) return;
      const isArchiving = !member.archived;
      
      setProcessing(true);
      try {
          if (isArchiving) {
              // Removed window.prompt due to sandbox restrictions, defaulting to today
              const updated = { 
                  ...member, 
                  archived: true,
                  endDate: new Date().toISOString().split('T')[0]
              };
              await dataService.updateStaff(updated, getLatestConfig(member.id));
          } else {
              const updated = { 
                  ...member, 
                  archived: false,
                  endDate: undefined
              };
              await dataService.updateStaff(updated, getLatestConfig(member.id));
          }
          await fetchData();
      } catch (err: any) {
          console.error("Staff archive failed", err);
      } finally {
          setProcessing(false);
      }
  };

  const toggleWorkingDay = (dayId: number) => {
    const currentDays = Array.isArray(staffForm.workingDays) ? staffForm.workingDays : [];
    if (currentDays.includes(dayId)) {
        setStaffForm({ ...staffForm, workingDays: currentDays.filter(d => d !== dayId) });
    } else {
        setStaffForm({ ...staffForm, workingDays: [...currentDays, dayId].sort() });
    }
  };

  const handleUpdateAllowance = (year: number, field: keyof LeaveAllowance, value: number) => {
      const currentAllowances = Array.isArray(staffForm.leaveAllowances) ? staffForm.leaveAllowances : [];
      const exists = currentAllowances.find(a => a.year === year);
      if (exists) {
          setStaffForm({ ...staffForm, leaveAllowances: currentAllowances.map(a => a.year === year ? { ...a, [field]: value } : a) });
      } else {
          setStaffForm({ ...staffForm, leaveAllowances: [...currentAllowances, { year, base: 0, brought: 0, sold: 0, carryOver: 0, [field]: value }] });
      }
  };

  const handleAddAllowanceYear = () => {
      const currentAllowances = Array.isArray(staffForm.leaveAllowances) ? staffForm.leaveAllowances : [];
      const maxYear = currentAllowances.length > 0 ? Math.max(...currentAllowances.map(a => a.year)) : new Date().getFullYear() - 1;
      setStaffForm({ ...staffForm, leaveAllowances: [...currentAllowances, { year: maxYear + 1, base: 200, brought: 0, sold: 0, carryOver: 0 }] });
  };

  // --- Role Handlers ---

  const handleOpenRoleModal = (role?: StaffRole) => {
    setRoleError(null);
    if (role) {
      setEditingRole(role);
      setRoleForm({
        roleName: role.roleName,
        band: role.band,
        hourlyRate: role.hourlyRate
      });
    } else {
      setEditingRole(null);
      setRoleForm({
        roleName: '',
        band: 'Mid',
        hourlyRate: 100
      });
    }
    setIsRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing || !roleForm.roleName) return;
    setProcessing(true);
    setRoleError(null);
    try {
      if (editingRole) {
        const updated: StaffRole = {
          ...editingRole,
          roleName: roleForm.roleName,
          band: roleForm.band,
          hourlyRate: roleForm.hourlyRate,
          archived: false
        };
        await dataService.updateRole(updated);
      } else {
        const lowerName = roleForm.roleName?.toLowerCase() || '';
        const existing = roles.find(r => r.roleName?.toLowerCase() === lowerName);
        
        if (existing) {
            if (existing.archived) {
                await dataService.updateRole({
                  ...existing,
                  band: roleForm.band,
                  hourlyRate: roleForm.hourlyRate,
                  archived: false
                });
            } else {
                setRoleError("A role with this name already exists.");
                setProcessing(false);
                return;
            }
        } else {
          const newRole: StaffRole = {
            id: `rc_${Date.now()}`,
            roleName: roleForm.roleName,
            band: roleForm.band,
            hourlyRate: roleForm.hourlyRate,
            effectiveDate: new Date().toISOString().split('T')[0],
            archived: false
          };
          await dataService.addRole(newRole);
        }
      }
      setIsRoleModalOpen(false);
      fetchData();
    } catch (err: any) {
      setRoleError(err.message || "Failed to save role");
    } finally {
      setProcessing(false);
    }
  };

  const handleRestoreRole = async (role: StaffRole) => {
    if (processing) return;
    setProcessing(true);
    try {
      await dataService.updateRole({ ...role, archived: false });
      await fetchData();
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteRole = async (id: string) => {
    if (processing) return;
    setProcessing(true);
    try {
      await dataService.deleteRole(id);
      await fetchData();
    } catch (err: any) {
      console.error("Role archive failed", err);
    } finally {
      setProcessing(false);
    }
  };

  // --- Permission Handlers ---

  const handleOpenPermissionModal = (permission?: Permission) => {
    setPermissionError(null);
    if (permission) {
      setEditingPermission(permission);
      setPermissionForm({ ...permission });
    } else {
      setEditingPermission(null);
      const initialAccess: Record<string, PageAccess> = {};
      SYSTEM_MODULES.forEach(module => {
        initialAccess[module.id] = {
          enabled: false,
          actions: module.availableActions.reduce((acc, action) => ({ ...acc, [action]: false }), {}),
        };
      });
      setPermissionForm({ 
        name: '', 
        access: initialAccess
      });
    }
    setIsPermissionModalOpen(true);
  };

  const handleSavePermission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing || !permissionForm.name) return;
    setProcessing(true);
    setPermissionError(null);

    try {
      if (editingPermission) {
        const updated = { ...editingPermission, ...permissionForm, archived: false } as Permission;
        await dataService.updatePermission(updated);
      } else {
        const lowerName = permissionForm.name?.toLowerCase() || '';
        const existing = permissions.find(r => r.name?.toLowerCase() === lowerName);
        
        if (existing) {
          if (existing.archived) {
            await dataService.updatePermission({ ...existing, archived: false, access: permissionForm.access || {} });
          } else {
            setPermissionError("A permission set with this name already exists.");
            setProcessing(false);
            return;
          }
        } else {
          const newPermission = { 
            id: `role_${Date.now()}`, 
            name: permissionForm.name!,
            access: permissionForm.access || {},
            archived: false 
          };
          await dataService.addPermission(newPermission);
        }
      }
      setIsPermissionModalOpen(false);
      fetchData();
    } catch (err: any) {
      setPermissionError(err.message || "Failed to save permission");
    } finally {
      setProcessing(false);
    }
  };

  const handleArchivePermission = async (permission: Permission) => {
    if (processing) return;
    setProcessing(true);
    try {
      if (permission.archived) {
        await dataService.updatePermission({ ...permission, archived: false });
      } else {
        await dataService.deletePermission(permission.id);
      }
      await fetchData();
    } finally {
      setProcessing(false);
    }
  };

  const toggleAction = (moduleId: PermissionId, action: PermissionAction) => {
    const access = { ...permissionForm.access };
    const moduleAccess = access[moduleId] || { enabled: false, actions: {} };
    const actions = { ...moduleAccess.actions };
    const viewAction = moduleId === 'leave' ? 'view_own' : 'view';
    
    const newValue = !actions[action];
    actions[action] = newValue;
    
    let newEnabled = moduleAccess.enabled;
    
    // If we enable any action, we must enable the module and the view action
    if (newValue) {
      newEnabled = true;
      actions[viewAction] = true;
    } else if (action === viewAction) {
      // If we disable the view action, we disable the whole module and all actions
      newEnabled = false;
      const module = SYSTEM_MODULES.find(m => m.id === moduleId);
      module?.availableActions.forEach(a => {
        actions[a] = false;
      });
    }
    
    access[moduleId] = {
      ...moduleAccess,
      enabled: newEnabled,
      actions
    };
    
    setPermissionForm({ ...permissionForm, access });
  };

  // --- Location Handlers ---
  const handleOpenLocationModal = (type: 'region' | 'office', item?: Region | Office) => {
      setLocType(type);
      setLocError(null);
      if (item) {
          setEditingLocation({ id: item.id, type });
          if (type === 'region') {
              setLocForm({ name: item.name, regionId: '' });
          } else {
              const office = item as Office;
              setLocForm({ name: office.name, regionId: office.regionId });
          }
      } else {
          setEditingLocation(null);
          setLocForm({ name: '', regionId: '' });
      }
      setIsLocationModalOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
      e.preventDefault();
      if (processing || !locForm.name) return;
      setProcessing(true);
      setLocError(null);
      try {
        if (editingLocation) {
            if (editingLocation.type === 'region') {
                await dataService.updateRegion({ id: editingLocation.id, name: locForm.name, archived: false });
            } else {
                await dataService.updateOffice({ 
                    id: editingLocation.id, 
                    name: locForm.name, 
                    regionId: locForm.regionId,
                    archived: false
                });
            }
        } else {
          if (locType === 'region') {
              const lowerName = locForm.name?.toLowerCase() || '';
              const existing = regions.find(r => r.name?.toLowerCase() === lowerName);
              if (existing) {
                  if (existing.archived) {
                      await dataService.updateRegion({ ...existing, archived: false });
                  } else {
                      setLocError("A region with this name already exists.");
                      setProcessing(false);
                      return;
                  }
              } else {
                  await dataService.addRegion({ id: `reg_${Date.now()}`, name: locForm.name, archived: false });
              }
          } else {
              const lowerName = locForm.name?.toLowerCase() || '';
              const existing = offices.find(o => o.name?.toLowerCase() === lowerName);
              if (existing) {
                  if (existing.archived) {
                      await dataService.updateOffice({ ...existing, archived: false });
                  } else {
                      setLocError("An office with this name already exists.");
                      setProcessing(false);
                      return;
                  }
              } else {
                  await dataService.addOffice({ 
                      id: `off_${Date.now()}`, 
                      name: locForm.name, 
                      regionId: locForm.regionId,
                      archived: false
                  });
              }
          }
        }
        setIsLocationModalOpen(false);
        setLocForm({ name: '', regionId: '' });
        setEditingLocation(null);
        fetchData();
      } catch (err: any) {
        setLocError(err.message || "Failed to save location");
      } finally {
        setProcessing(false);
      }
  };

  const handleRestoreRegion = async (reg: Region) => {
    if (processing) return;
    setProcessing(true);
    try {
      await dataService.updateRegion({ ...reg, archived: false });
      await fetchData();
    } finally {
      setProcessing(false);
    }
  };
  const handleRestoreOffice = async (off: Office) => {
    if (processing) return;
    setProcessing(true);
    try {
      await dataService.updateOffice({ ...off, archived: false });
      await fetchData();
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteRegion = async (id: string) => {
      if (processing) return;
      setProcessing(true);
      try {
          await dataService.deleteRegion(id);
          await fetchData();
      } catch (err: any) {
          console.error("Region archive failed", err);
      } finally {
          setProcessing(false);
      }
  };

  const handleDeleteOffice = async (id: string) => {
      if (processing) return;
      setProcessing(true);
      try {
          await dataService.deleteOffice(id);
          await fetchData();
      } catch (err: any) {
          console.error("Office archive failed", err);
      } finally {
          setProcessing(false);
      }
  };

  const handleOpenSectorModal = (sector?: import('../types').Sector) => {
    setSectorError(null);
    if (sector) {
      setEditingSector(sector);
      setSectorForm({ name: sector.name });
    } else {
      setEditingSector(null);
      setSectorForm({ name: '' });
    }
    setIsSectorModalOpen(true);
  };

  const handleSaveSector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    setProcessing(true);
    setSectorError(null); // Clear error

    try {
      const lowerName = sectorForm.name?.toLowerCase() || '';
      // Check for ANY existing sector with this name that IS NOT the one being edited
      const existing = sectors.find(s => s.name?.toLowerCase() === lowerName && (!editingSector || s.id !== editingSector.id));

      if (existing) {
        if (existing.archived) {
             // Auto-unarchive without blocking confirm
             await dataService.updateSector({ ...existing, archived: false });
        } else {
             setSectorError("A sector with this name already exists.");
             setProcessing(false);
             return;
        }
      } else {
        if (editingSector) {
          await dataService.updateSector({ ...editingSector, name: sectorForm.name, archived: false });
        } else {
          await dataService.addSector({ id: `sec_${Date.now()}`, name: sectorForm.name, archived: false });
        }
      }

      setIsSectorModalOpen(false);
      setSectorForm({ name: '' });
      fetchData();
    } catch (e: any) {
        setSectorError(e.message || "An error occurred while saving.");
        console.error("Save failed", e);
    } finally {
      setProcessing(false);
    }
  };

  const handleRestoreSector = async (sec: import('../types').Sector) => {
    await dataService.updateSector({ ...sec, archived: false });
    fetchData();
  };

  const handleDeleteSector = async (id: string) => {
    if (processing) return;
    try {
        setProcessing(true);
        await dataService.deleteSector(id);
        await fetchData();
      } catch (e: any) {
          console.error("Archive failed", e);
      } finally {
        setProcessing(false);
      }
  };

  const availableRoles = useMemo(() => {
      const uniqueNames = Array.from(new Set(roles.filter(r => !r.archived).map(r => r.roleName)));
      uniqueNames.sort();
      return uniqueNames;
  }, [roles]);


  if (loading) return <LoadingScreen message="Loading admin dashboard..." />;

  return (
    <div className="space-y-6">
      {/* ... (Header and Tabs code same as before) ... */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Administration</h2>
          <p className="text-gray-500">Manage teams, staff, locations, and rates.</p>
        </div>
        <div className="flex items-center gap-3 px-4 py-2 bg-blue-50 border border-blue-100 rounded-xl shadow-sm">
           <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">Show Archived</span>
           <button 
             onClick={() => setShowArchived(!showArchived)}
             className={`w-12 h-6 rounded-full transition-all duration-300 relative ${showArchived ? 'bg-blue-600 shadow-inner' : 'bg-gray-300'}`}
             title={showArchived ? 'Hide Archived Items' : 'Show Archived Items'}
           >
              <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow-md transition-transform duration-300 ${showArchived ? 'translate-x-6' : ''}`} />
           </button>
        </div>
      </div>

      <div className="border-b border-gray-200 overflow-x-auto overflow-y-hidden no-scrollbar">
        <nav className="-mb-px flex space-x-8">
          {['teams', 'staff', 'locations', 'roles', 'sectors', 'permissions'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab as Tab)}
                className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center capitalize ${
                  activeTab === tab
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab}
              </button>
          ))}
        </nav>
      </div>

      {/* Teams Content (Hidden for brevity, same as before) */}
      {activeTab === 'teams' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => handleOpenTeamModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center"><Plus className="w-4 h-4 mr-2" /> Add Team</button>
          </div>
          <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Members</th><th className="relative px-6 py-3"></th></tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {teams.filter(t => !t.archived || showArchived).map((team) => (
                    <tr key={team.id} className={team.archived ? 'bg-gray-50 opacity-60 italic' : ''}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        <div className="flex items-center gap-2">
                           {team.name}
                           {team.archived && <Badge variant="default" className="text-[10px]">Archived</Badge>}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{staff.filter(s => s.teamId === team.id && !s.archived).length} Active Staff</td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end gap-3 text-gray-400">
                           <button onClick={() => handleOpenTeamModal(team)} className="hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
                           <button 
                             disabled={processing}
                             onClick={() => handleArchiveTeam(team)} 
                             className={`${team.archived ? 'hover:text-green-600' : 'hover:text-red-600'} disabled:opacity-50`} 
                             title={team.archived ? 'Restore' : 'Archive'}
                           >
                              {team.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                           </button>
                        </div>
                      </td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Staff Content */}
      {activeTab === 'staff' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => handleOpenStaffModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center"><Plus className="w-4 h-4 mr-2" /> Add Staff Member</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {staff.filter(s => !s.archived || showArchived).sort((a,b) => (a.archived === b.archived ? 0 : a.archived ? 1 : -1)).map(member => {
              const config = getLatestConfig(member.id);
              const team = teams.find(t => t.id === member.teamId);
              const office = offices.find(o => o.id === member.officeId);
              const lineManager = staff.find(s => s.id === member.lineManagerId);
              
              return (
                <Card key={member.id} className={`relative flex flex-col h-full group ${member.archived ? 'bg-gray-50 opacity-70 border-dashed' : ''}`}>
                  <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                    <button onClick={() => handleOpenStaffModal(member)} className="p-2 bg-gray-100 rounded-full hover:bg-blue-100 text-gray-600 hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
                    <button 
                      disabled={processing}
                      onClick={() => handleArchiveStaff(member)} 
                      className={`p-2 bg-gray-100 rounded-full hover:bg-red-100 text-gray-600 hover:text-red-600 disabled:opacity-50`} 
                      title={member.archived ? 'Unarchive' : 'Archive'}
                    >
                        {member.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                  </div>
                  
                  <div className="flex items-center gap-4 mb-4">
                     <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xs font-bold text-lg border ${member.archived ? 'bg-gray-200 text-gray-400 border-gray-300' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                        {member.fullName.split(' ').map(n => n[0]).join('')}
                     </div>
                     <div>
                       <h3 className="text-lg font-bold text-gray-900 leading-tight">{member.fullName}</h3>
                       <p className="text-sm text-gray-500">{member.jobTitle}</p>
                     </div>
                  </div>
                  
                  <div className="space-y-2 border-t border-gray-100 pt-3 text-sm">
                    <div className="flex justify-between"><span className="text-gray-500">Team</span><span className="font-medium text-gray-900">{team?.name || 'Unassigned'}</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Office</span><span className="font-medium text-gray-900">{office?.name || 'Unknown'}</span></div>
                    <div className="flex justify-between"><span className="text-gray-500">Start Date</span><span className="font-medium text-gray-900">{member.startDate}</span></div>
                    {member.endDate && <div className="flex justify-between"><span className="text-gray-500">End Date</span><span className="font-medium text-red-600">{member.endDate}</span></div>}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Roles & Locations Content */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => handleOpenRoleModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center">
              <Plus className="w-4 h-4 mr-2" /> Add Role
            </button>
          </div>
          <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Band</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Rates</th>
                  <th className="relative px-6 py-3 text-right"></th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {roles.filter(r => (!r.archived || showArchived)).map((role) => (
                  <tr key={role.id} className={role.archived ? 'bg-gray-50 opacity-60' : ''}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                       <div className="flex items-center gap-2">
                           {role.roleName}
                           {role.archived && <Badge variant="default" className="text-[10px]">Archived</Badge>}
                        </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <Badge variant={role.band === 'Director' ? 'blue' : role.band === 'Senior' ? 'indigo' : 'default'}>
                        {role.band}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      £{role.hourlyRate}/hr
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex justify-end gap-2 text-gray-400">
                        <button onClick={() => handleOpenRoleModal(role)} className="hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
                        <button 
                          disabled={processing}
                          onClick={() => role.archived ? handleRestoreRole(role) : handleDeleteRole(role.id)} 
                          className={`${role.archived ? 'hover:text-green-600' : 'hover:text-red-600'} disabled:opacity-50`} 
                          title={role.archived ? 'Restore' : 'Archive'}
                        >
                            {role.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'locations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Regions */}
          <div className="flex flex-col h-full space-y-4">
            <div className="flex justify-between items-center shrink-0">
              <h3 className="text-lg font-bold text-gray-900">Regions</h3>
              <button onClick={() => handleOpenLocationModal('region')} className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center">
                <Plus className="w-4 h-4 mr-1" /> Add Region
              </button>
            </div>
            <div className="bg-white shadow rounded-lg border border-gray-200 flex-1 overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <tbody className="divide-y divide-gray-200">
                  {regions.filter(r => !r.archived || showArchived).map(region => (
                    <tr key={region.id} className={region.archived ? 'bg-gray-50 opacity-60' : ''}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 flex items-center gap-2">
                            {region.name}
                            {region.archived && <span className="text-[10px] bg-gray-200 text-gray-500 px-1.5 py-0.5 rounded">Archived</span>}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end gap-3 text-gray-400">
                            <button onClick={() => handleOpenLocationModal('region', region)} className="hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
                            <button 
                              disabled={processing}
                              onClick={() => region.archived ? handleRestoreRegion(region) : handleDeleteRegion(region.id)} 
                              className={`${region.archived ? 'hover:text-green-600' : 'hover:text-red-600'} disabled:opacity-50`} 
                              title={region.archived ? 'Restore' : 'Archive'}
                            >
                                {region.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                            </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {regions.length === 0 && (
                    <tr><td colSpan={2} className="px-6 py-8 text-center text-gray-400 italic text-sm">No regions defined.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Offices */}
          <div className="flex flex-col h-full space-y-4">
            <div className="flex justify-between items-center shrink-0">
              <h3 className="text-lg font-bold text-gray-900">Offices</h3>
              <button onClick={() => handleOpenLocationModal('office')} className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center">
                <Plus className="w-4 h-4 mr-1" /> Add Office
              </button>
            </div>
            <div className="bg-white shadow rounded-lg border border-gray-200 flex-1 overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <tbody className="divide-y divide-gray-200">
                  {offices.filter(o => !o.archived || showArchived).map(office => {
                      const region = regions.find(r => r.id === office.regionId);
                      return (
                        <tr key={office.id} className={office.archived ? 'bg-gray-50 opacity-60' : ''}>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900 flex items-center gap-2">
                                {office.name}
                                {office.archived && <span className="text-[10px] bg-gray-200 text-gray-500 px-1.5 py-0.5 rounded">Archived</span>}
                            </div>
                            <div className="text-xs text-gray-500">{region?.name || 'No Region'}</div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <div className="flex justify-end gap-3 text-gray-400">
                                <button onClick={() => handleOpenLocationModal('office', office)} className="hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
                                <button 
                                  disabled={processing}
                                  onClick={() => office.archived ? handleRestoreOffice(office) : handleDeleteOffice(office.id)} 
                                  className={`${office.archived ? 'hover:text-green-600' : 'hover:text-red-600'} disabled:opacity-50`} 
                                  title={office.archived ? 'Restore' : 'Archive'}
                                >
                                    {office.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                                </button>
                            </div>
                          </td>
                        </tr>
                      );
                  })}
                  {offices.length === 0 && (
                    <tr><td colSpan={2} className="px-6 py-8 text-center text-gray-400 italic text-sm">No offices defined.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'sectors' && (
        <div className="space-y-4">
          <div className="flex justify-end">
             <button onClick={() => handleOpenSectorModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center">
                <Plus className="w-4 h-4 mr-2" /> Add Sector
             </button>
          </div>
          <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
             <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                   <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sector Name</th>
                      <th className="relative px-6 py-3 text-right"></th>
                   </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                   {sectors.filter(s => !s.archived || showArchived).map(sector => (
                      <tr key={sector.id} className={`hover:bg-gray-50 transition-colors ${sector.archived ? 'bg-gray-50 opacity-60' : ''}`}>
                         <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            <div className="flex items-center gap-2">
                               {sector.name}
                               {sector.archived && <span className="text-[10px] bg-gray-200 text-gray-500 px-1.5 py-0.5 rounded">Archived</span>}
                            </div>
                         </td>
                         <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <div className="flex justify-end gap-3 text-gray-400">
                               <button onClick={() => handleOpenSectorModal(sector)} className="hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>
                               <button disabled={processing} onClick={() => sector.archived ? handleRestoreSector(sector) : handleDeleteSector(sector.id)} className={`${sector.archived ? 'hover:text-green-600' : 'hover:text-red-600'} disabled:opacity-50`} title={sector.archived ? 'Restore' : 'Archive'}>
                                  {sector.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                               </button>
                            </div>
                         </td>
                      </tr>
                   ))}
                   {sectors.length === 0 && (
                      <tr>
                         <td className="px-6 py-12 text-center text-gray-400 italic" colSpan={2}>
                            No sectors defined yet.
                         </td>
                      </tr>
                   )}
                </tbody>
             </table>
          </div>
        </div>
      )}

      {activeTab === 'permissions' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-blue-50/50 p-4 rounded-xl border border-blue-100">
            <div>
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Permission Configuration
              </h3>
              <p className="text-xs text-blue-700 mt-1">Define functional access sets for different staff levels.</p>
            </div>
            <button onClick={() => handleOpenPermissionModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center shadow-sm">
              <Plus className="w-4 h-4 mr-2" /> Add Permission Set
            </button>
          </div>

          <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 text-left">
                <tr>
                  <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Set Name</th>
                  <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Members</th>
                  <th className="relative px-6 py-3 text-right"></th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {permissions.filter(r => !r.archived || showArchived).map((permission) => {
                  const permissionMembers = staff.filter(s => s.permissionIds?.includes(permission.id) && !s.archived);
                  return (
                    <tr key={permission.id} className={`${permission.archived ? 'bg-gray-50 opacity-60' : 'hover:bg-gray-50 transition-colors'}`}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        <div className="flex items-center gap-2">
                          {permission.name}
                          {permission.archived && <span className="text-[10px] bg-gray-200 text-gray-500 px-1.5 py-0.5 rounded">Archived</span>}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <div className="flex items-center gap-1">
                          <Users className="w-4 h-4 text-gray-300" />
                          {permissionMembers.length} staff
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end gap-3 text-gray-400">
                          <button onClick={() => handleOpenPermissionModal(permission)} className="hover:text-blue-600 transition-colors"><Edit2 className="w-4 h-4" /></button>
                          <button 
                            disabled={processing} 
                            onClick={() => handleArchivePermission(permission)} 
                            className={`${permission.archived ? 'hover:text-green-600' : 'hover:text-red-600'} disabled:opacity-50 transition-colors`} 
                            title={permission.archived ? 'Restore' : 'Archive'}
                          >
                            {permission.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {permissions.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-6 py-12 text-center text-gray-400 italic bg-gray-50/30">
                      No permission sets defined. Add one to manage page access.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Modal
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        title={editingStaff ? 'Edit Staff Member' : 'Add Staff Member'}
        maxWidth="max-w-6xl"
      >
        {staffError && (
          <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm mb-4">
            {staffError}
          </div>
        )}
        <form onSubmit={handleSaveStaff} className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-6">
            <div className="space-y-6">
                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Full Name</label>
                    <input required type="text" className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all" value={staffForm.fullName || ''} onChange={e => setStaffForm({ ...staffForm, fullName: e.target.value })} />
                </div>
                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Email Address</label>
                    <input required type="email" className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all" value={staffForm.email || ''} onChange={e => setStaffForm({ ...staffForm, email: e.target.value })} />
                </div>
                
                {!editingStaff && (
                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Initial Password</label>
                    <div className="relative">
                    <input 
                        required={!editingStaff} 
                        type={showPassword ? 'text' : 'password'} 
                        className="w-full border border-gray-200 rounded-xl px-4 py-3 pr-10 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all" 
                        placeholder="Assign a default password"
                        value={staffPassword} 
                        onChange={e => setStaffPassword(e.target.value)} 
                    />
                    <button 
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    </div>
                </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Job Role</label>
                        <select required className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all bg-white" value={staffForm.jobTitle || ''} onChange={e => setStaffForm({ ...staffForm, jobTitle: e.target.value })}>
                            <option value="">Select Role...</option>
                            {availableRoles.map(role => <option key={role} value={role}>{role}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Team</label>
                        <select className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all bg-white" value={staffForm.teamId || ''} onChange={e => setStaffForm({ ...staffForm, teamId: e.target.value })}>
                            <option value="" disabled>Select Team</option>
                            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </div>
                </div>
                
                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Office Location</label>
                    <select className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all bg-white" value={staffForm.officeId || ''} onChange={e => setStaffForm({...staffForm, officeId: e.target.value})}>
                        <option value="" disabled>Select Office</option>
                        {regions.map(region => (
                            <optgroup key={region.id} label={region.name}>
                                {offices.filter(o => o.regionId === region.id).map(office => <option key={office.id} value={office.id}>{office.name}</option>)}
                            </optgroup>
                        ))}
                    </select>
                </div>
            </div>

            <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Start Date</label>
                        <input required type="date" className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all" value={staffForm.startDate || ''} onChange={e => setStaffForm({ ...staffForm, startDate: e.target.value })} />
                    </div>
                     {staffForm.archived && (
                       <div>
                           <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">End Date</label>
                           <input required={staffForm.archived} type="date" className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all" value={staffForm.endDate || ''} onChange={e => setStaffForm({ ...staffForm, endDate: e.target.value })} />
                       </div>
                     )}
                </div>

                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Line Manager</label>
                    <select 
                        className="w-full border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all bg-white" 
                        value={staffForm.lineManagerId || ''} 
                        onChange={e => setStaffForm({...staffForm, lineManagerId: e.target.value})}
                    >
                        <option value="">None / Director</option>
                        {staff
                            .filter(s => s.id !== editingStaff?.id && !s.archived)
                            .map(s => <option key={s.id} value={s.id}>{s.fullName}</option>)
                        }
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Working Schedule</label>
                    <div className="flex gap-2">
                        {WORKING_DAYS.map(day => (
                            <button
                                key={day.id}
                                type="button"
                                onClick={() => toggleWorkingDay(day.id)}
                                className={`w-11 h-11 rounded-full text-xs font-black transition-all ${
                                    (Array.isArray(staffForm.workingDays) ? staffForm.workingDays : []).includes(day.id)
                                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-100 ring-2 ring-blue-600 ring-offset-2 border-none'
                                        : 'bg-gray-50 text-gray-400 hover:bg-gray-100 border border-gray-100'
                                }`}
                            >
                                {day.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-3 gap-4 border border-gray-100 rounded-2xl p-4 bg-gray-50/50 shadow-sm">
                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Weekly Hrs</label>
                        <input 
                            type="number" 
                            className="w-full border-none bg-white rounded-lg p-2 font-bold text-gray-700 shadow-sm focus:ring-2 focus:ring-blue-500 transition-all outline-none"
                            value={staffConfigForm.weeklyCapacity}
                            onChange={e => setStaffConfigForm({...staffConfigForm, weeklyCapacity: Number(e.target.value)})}
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Target %</label>
                        <input 
                            type="number" 
                            step="0.1" max="1" min="0"
                            className="w-full border-none bg-white rounded-lg p-2 font-bold text-gray-700 shadow-sm focus:ring-2 focus:ring-blue-500 transition-all outline-none"
                            value={staffConfigForm.targetUtilization}
                            onChange={e => setStaffConfigForm({...staffConfigForm, targetUtilization: Number(e.target.value)})}
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Cost Rate (£)</label>
                        <input 
                            type="number" 
                            className="w-full border-none bg-white rounded-lg p-2 font-bold text-gray-700 shadow-sm focus:ring-2 focus:ring-blue-500 transition-all outline-none"
                            value={staffConfigForm.hourlyRate}
                            onChange={e => setStaffConfigForm({...staffConfigForm, hourlyRate: Number(e.target.value)})}
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Page Permissions (Select Multiple)</label>
                    <div className="grid grid-cols-2 gap-2 bg-gray-50 p-4 rounded-xl border border-gray-100 max-h-48 overflow-y-auto">
                        {permissions.filter(r => !r.archived).map(permission => {
                            const isSelected = (staffForm.permissionIds || []).includes(permission.id);
                            return (
                                <button
                                    key={permission.id}
                                    type="button"
                                    onClick={() => {
                                        const current = staffForm.permissionIds || [];
                                        if (isSelected) {
                                            setStaffForm({ ...staffForm, permissionIds: current.filter(id => id !== permission.id) });
                                        } else {
                                            setStaffForm({ ...staffForm, permissionIds: [...current, permission.id] });
                                        }
                                    }}
                                    className={`flex items-center gap-2 p-2 rounded-lg text-xs font-medium transition-all ${
                                        isSelected 
                                            ? 'bg-blue-600 text-white shadow-sm' 
                                            : 'bg-white text-gray-600 border border-gray-100 hover:border-blue-200'
                                    }`}
                                >
                                    <div className={`w-3 h-3 rounded flex items-center justify-center border ${isSelected ? 'bg-white border-white' : 'bg-gray-50 border-gray-200'}`}>
                                        {isSelected && <Check className="w-2.5 h-2.5 text-blue-600" />}
                                    </div>
                                    {permission.name}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="lg:col-span-2 pt-6 border-t border-gray-100">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Leave Allowance (Hours)</label>
                <div className="space-y-3 max-h-[500px] overflow-y-auto px-1">
                    {(Array.isArray(staffForm.leaveAllowances) ? staffForm.leaveAllowances : [])
                      .sort((a,b) => a.year - b.year)
                      .map((allowance, index) => {
                        const total = (Number(allowance.base || 0) + Number(allowance.brought || 0) - Number(allowance.sold || 0) + Number(allowance.carryOver || 0));
                        return (
                            <div key={index} className="p-4 bg-white border border-gray-100 rounded-2xl shadow-sm hover:border-blue-100 transition-all">
                                <div className="flex flex-col xl:flex-row xl:items-center gap-6">
                                    <div className="flex items-center gap-3 min-w-[100px]">
                                        <div className="p-2 bg-blue-50 rounded-lg">
                                            <Calendar className="w-4 h-4 text-blue-600" />
                                        </div>
                                        <div>
                                            <label className="block text-[8px] uppercase text-gray-400 font-black tracking-tighter">Year</label>
                                            <select 
                                                className="font-black text-lg text-gray-900 bg-transparent border-none p-0 focus:ring-0 cursor-pointer"
                                                value={allowance.year}
                                                onChange={(e) => handleUpdateAllowance(allowance.year, 'year', Number(e.target.value))}
                                            >
                                                {Array.from({ length: 21 }, (_, i) => 2020 + i).map(year => (
                                                    <option key={year} value={year}>{year}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div>
                                            <label className="block text-[10px] uppercase text-gray-400 font-bold mb-1">Base</label>
                                            <input 
                                                type="number"
                                                className="w-full border border-gray-100 bg-gray-50/50 rounded-xl px-3 py-2 text-sm font-bold focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                                value={allowance.base || 0}
                                                onChange={(e) => handleUpdateAllowance(allowance.year, 'base', Number(e.target.value))}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] uppercase text-gray-400 font-bold mb-1">Brought Fwd</label>
                                            <input 
                                                type="number"
                                                className="w-full border border-gray-100 bg-gray-50/50 rounded-xl px-3 py-2 text-sm font-bold focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                                                value={allowance.brought || 0}
                                                onChange={(e) => handleUpdateAllowance(allowance.year, 'brought', Number(e.target.value))}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] uppercase text-gray-400 font-bold mb-1 text-red-500">Sold (-)</label>
                                            <input 
                                                type="number"
                                                className="w-full border border-gray-100 bg-gray-50/50 rounded-xl px-3 py-2 text-sm font-bold text-red-600 focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition-all"
                                                value={allowance.sold || 0}
                                                onChange={(e) => handleUpdateAllowance(allowance.year, 'sold', Number(e.target.value))}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] uppercase text-gray-400 font-bold mb-1 text-green-500">Adjustment</label>
                                            <input 
                                                type="number"
                                                className="w-full border border-gray-100 bg-gray-50/50 rounded-xl px-3 py-2 text-sm font-bold text-green-600 focus:bg-white focus:ring-2 focus:ring-green-500 outline-none transition-all"
                                                value={allowance.carryOver || 0}
                                                onChange={(e) => handleUpdateAllowance(allowance.year, 'carryOver', Number(e.target.value))}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between xl:justify-end gap-6 xl:min-w-[160px] border-t xl:border-t-0 xl:border-l border-gray-100 pt-3 xl:pt-0 xl:pl-6">
                                        <div className="text-right">
                                            <label className="block text-[8px] uppercase text-gray-400 font-black tracking-tighter">Full Allowance</label>
                                            <span className="text-xl font-black text-blue-600">{total}h</span>
                                        </div>
                                        <button 
                                            type="button" 
                                            onClick={() => {
                                                const currentAllowances = Array.isArray(staffForm.leaveAllowances) ? staffForm.leaveAllowances : [];
                                                setStaffForm({ ...staffForm, leaveAllowances: currentAllowances.filter(a => a.year !== allowance.year) });
                                            }}
                                            className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                        >
                                            <UserMinus className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    <button type="button" onClick={handleAddAllowanceYear} className="w-full py-4 border-2 border-dashed border-gray-200 rounded-2xl text-xs font-bold text-gray-400 hover:border-blue-200 hover:text-blue-500 hover:bg-blue-50/30 transition-all flex items-center justify-center group">
                        <Plus className="w-4 h-4 mr-2 group-hover:scale-110 transition-transform" /> Add Allowance Year
                    </button>
                </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-8 border-t border-gray-100">
            <button type="button" onClick={() => setIsStaffModalOpen(false)} className="px-6 py-3 text-gray-600 font-bold hover:bg-gray-50 rounded-2xl transition-all uppercase tracking-widest text-[10px]">Cancel</button>
            <button type="submit" disabled={processing} className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 disabled:opacity-50 flex items-center gap-2 uppercase tracking-widest text-[10px]">
                {processing ? <Activity className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {processing ? 'Saving...' : 'Save Staff Member'}
            </button>
          </div>
        </form>
      </Modal>
      
      {/* Modal: Team */}
      <Modal
        isOpen={isTeamModalOpen}
        onClose={() => setIsTeamModalOpen(false)}
        title={editingTeam ? 'Edit Team' : 'Add Team'}
      >
        {teamError && (
          <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm mb-4">
            {teamError}
          </div>
        )}
        <form onSubmit={handleSaveTeam} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1" id="team-name-label">Team Name</label>
            <input required type="text" className="w-full border border-gray-300 rounded-lg p-2" value={teamForm.name || ''} onChange={e => setTeamForm({ ...teamForm, name: e.target.value })} />
          </div>

          {editingTeam && (
            <div className="space-y-4 border-t border-gray-100 pt-4 mt-4">
              <h4 className="text-sm font-bold text-gray-900">Team Members</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                {staff.filter(s => s.teamId === editingTeam.id && !s.archived).map(member => (
                  <div key={member.id} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg group text-sm">
                    <span className="text-gray-700">{member.fullName}</span>
                    <button 
                      type="button"
                      onClick={() => handleRemoveFromTeam(member)}
                      className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                      title="Remove from team"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {staff.filter(s => s.teamId === editingTeam.id && !s.archived).length === 0 && (
                  <p className="text-xs text-gray-400 italic py-2">No members assigned to this team.</p>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">Add Member</label>
                <select 
                  className="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  onChange={(e) => {
                    if (e.target.value) {
                      handleAddToTeam(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  value=""
                >
                  <option value="" disabled>Select staff to add...</option>
                  {staff
                    .filter(s => !s.archived && s.teamId !== editingTeam.id)
                    .sort((a,b) => a.fullName.localeCompare(b.fullName))
                    .map(s => {
                      const currentTeam = teams.find(t => t.id === s.teamId);
                      return (
                        <option key={s.id} value={s.id}>
                          {s.fullName} {currentTeam ? `(Moves from ${currentTeam.name})` : '(No Team)'}
                        </option>
                      );
                    })
                  }
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 mt-6 border-t border-gray-100 pt-4">
            <button type="button" onClick={() => setIsTeamModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium">Close</button>
            <button type="submit" disabled={processing} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium shadow-sm disabled:opacity-50 flex items-center">
                {processing && <Activity className="w-4 h-4 mr-2 animate-spin" />}
                {processing ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title={editingRole ? 'Edit Role' : 'Add Role'}
      >
        {roleError && (
          <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm mb-4">
            {roleError}
          </div>
        )}
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Role Name</label>
            <input required type="text" className="w-full border border-gray-300 rounded-lg p-2" value={roleForm.roleName} onChange={e => setRoleForm({ ...roleForm, roleName: e.target.value })} placeholder="e.g. Creative Lead" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Band</label>
            <select className="w-full border border-gray-300 rounded-lg p-2" value={roleForm.band} onChange={e => setRoleForm({ ...roleForm, band: e.target.value as RateBand })}>
              {BANDS.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hourly Rate (£)</label>
              <input required type="number" className="w-full border border-gray-300 rounded-lg p-2" value={roleForm.hourlyRate} onChange={e => setRoleForm({ ...roleForm, hourlyRate: Number(e.target.value) })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-6">
            <button type="button" onClick={() => setIsRoleModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={processing} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center">
                {processing && <Activity className="w-4 h-4 mr-2 animate-spin" />}
                {processing ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        title={`${editingLocation ? 'Edit' : 'Add'} ${locType === 'region' ? 'Region' : 'Office'}`}
      >
        {locError && (
          <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm mb-4">
            {locError}
          </div>
        )}
        <form onSubmit={handleSaveLocation} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input required type="text" className="w-full border border-gray-300 rounded-lg p-2" value={locForm.name} onChange={e => setLocForm({ ...locForm, name: e.target.value })} />
          </div>
          {locType === 'office' && (
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Region</label>
                <select required className="w-full border border-gray-300 rounded-lg p-2" value={locForm.regionId} onChange={e => setLocForm({ ...locForm, regionId: e.target.value })}>
                    <option value="" disabled>Select Region</option>
                    {regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
            </div>
          )}
          <div className="flex justify-end gap-2 mt-6">
            <button type="button" onClick={() => setIsLocationModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={processing} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center">
                {processing && <Activity className="w-4 h-4 mr-2 animate-spin" />}
                {processing ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
      <Modal
         isOpen={isSectorModalOpen}
         onClose={() => setIsSectorModalOpen(false)}
         title={editingSector ? 'Edit Sector' : 'Add New Sector'}
      >
        {sectorError && (
          <div className="p-3 bg-red-50 text-red-600 rounded-xl text-sm font-medium mb-4">
            {sectorError}
          </div>
        )}
        <form onSubmit={handleSaveSector} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Sector Name</label>
            <input 
               required 
               type="text" 
               autoFocus
               className="w-full border border-gray-300 rounded-xl p-3 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all" 
               placeholder="e.g. Technology, Retail, Healthcare"
               value={sectorForm.name} 
               onChange={e => setSectorForm({ ...sectorForm, name: e.target.value })} 
            />
          </div>
          <div className="flex justify-end gap-3 mt-8">
            <button type="button" onClick={() => setIsSectorModalOpen(false)} className="px-6 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-bold transition-all">Cancel</button>
            <button 
               type="submit" 
               disabled={processing}
               className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-500/20 disabled:opacity-50 flex items-center gap-2 transition-all"
            >
                {processing && <Activity className="w-4 h-4 animate-spin" />}
                {processing ? 'Saving...' : 'Save Sector'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isPermissionModalOpen}
        onClose={() => setIsPermissionModalOpen(false)}
        title={editingPermission ? 'Edit Permission Set' : 'Add Permission Set'}
        maxWidth="max-w-lg"
      >
        {permissionError && (
          <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm mb-4">
            {permissionError}
          </div>
        )}
        <form onSubmit={handleSavePermission} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Set Name</label>
            <input 
              required 
              type="text" 
              className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none" 
              value={permissionForm.name || ''} 
              onChange={e => setPermissionForm({ ...permissionForm, name: e.target.value })} 
              placeholder="e.g. Finance Admin, Project Lead" 
            />
          </div>

          <div className="space-y-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Select Module to Configure</label>
              <div className="relative group">
                <select 
                  className="w-full bg-white border-2 border-gray-100 rounded-2xl p-4 font-black text-gray-900 appearance-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100 outline-none transition-all cursor-pointer"
                  value={selectedModuleId}
                  onChange={(e) => setSelectedModuleId(e.target.value as PermissionId)}
                >
                  {SYSTEM_MODULES.map(m => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400 group-hover:text-blue-600 transition-colors">
                  <LayoutGrid className="w-5 h-5" />
                </div>
              </div>
            </div>

            <div className="bg-gray-50/50 rounded-3xl border border-gray-100 p-6 space-y-4">
              {(() => {
                const module = SYSTEM_MODULES.find(m => m.id === selectedModuleId)!;
                const moduleAccess = (permissionForm.access || {})[module.id] || { enabled: false, actions: {} };
                const isEnabled = moduleAccess.enabled;
                const viewAction = module.id === 'leave' ? 'view_own' : 'view';

                return (
                  <div className="space-y-6">
                    <div className="pb-4 border-b border-gray-100">
                      <h3 className="text-lg font-black text-gray-900">{module.label} Access</h3>
                      <p className="text-sm text-gray-500 font-medium">Configure individual actions for this section</p>
                    </div>

                    <div className="space-y-3">
                      {module.availableActions.map(action => {
                        const isActionEnabled = moduleAccess.actions[action];
                        const isViewAction = action === viewAction;
                        
                        return (
                          <div 
                            key={action}
                            className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${
                              isActionEnabled 
                                ? 'bg-white border-blue-100 shadow-sm' 
                                : 'bg-transparent border-gray-100 opacity-60'
                            }`}
                          >
                            <div className="flex flex-col">
                              <span className={`text-sm font-bold ${isActionEnabled ? 'text-gray-900' : 'text-gray-500'}`}>
                                {ACTION_LABELS[action]}
                              </span>
                              {isViewAction && (
                                <span className="text-[10px] text-blue-600 font-black uppercase tracking-wider">Required for visibility</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleAction(module.id, action)}
                              className={`w-12 h-6 rounded-full relative transition-all duration-300 ${isActionEnabled ? 'bg-blue-600 shadow-md shadow-blue-50' : 'bg-gray-200'}`}
                            >
                              <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all duration-300 ${isActionEnabled ? 'left-6.5' : 'left-0.5'}`} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-8">
            <button type="button" onClick={() => setIsPermissionModalOpen(false)} className="px-6 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-bold transition-all">Cancel</button>
            <button 
              type="submit" 
              disabled={processing} 
              className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-500/20 disabled:opacity-50 flex items-center gap-2 transition-all"
            >
                {processing && <Activity className="w-4 h-4 animate-spin" />}
                {processing ? 'Saving...' : 'Save Set'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
