
import { 
    Client, Project, Staff, StaffHistory, Allocation, LeaveRequest, 
    Quote, StaffRole, Team, Sector, Timesheet, ProjectStatus, Engagement, ProjectExpense, QuoteTemplate, Region, Office, HardwareItem, Permission, LeaveAllowance
  } from '../types';
  
  export type StaffFinancialConfig = {
    hourlyRate: number;
    weeklyCapacity: number;
    targetUtilization: number;
  };

  export interface IDataProvider {
    // Clients
    getClients(): Promise<Client[]>;
    getClientById(id: string): Promise<Client | undefined>;
    addClient(client: Client): Promise<Client>;
    updateClient(client: Client): Promise<Client>;
  
    // Engagements
    getEngagementsByClient(clientId: string): Promise<Engagement[]>;
    getAllEngagements(): Promise<Engagement[]>; // Useful for dashboard lists
    addEngagement(engagement: Engagement): Promise<Engagement>;

    // Projects
    getProjects(): Promise<Project[]>;
    getProjectsByClient(clientId: string): Promise<Project[]>;
    getProjectById(id: string): Promise<Project | undefined>;
    addProject(project: Project): Promise<Project>;
    updateProject(project: Project): Promise<Project>; // Added generic update
    updateProjectStatus(id: string, status: ProjectStatus): Promise<Project | undefined>;
    
    // Project Expenses (Actuals)
    getProjectExpenses(projectId: string): Promise<ProjectExpense[]>;
    addProjectExpense(expense: ProjectExpense): Promise<ProjectExpense>;
    deleteProjectExpense(projectId: string, id: string): Promise<void>;

    // Financials & Burn Rate
    // Calculates actual spend based on Timesheets * Historical Staff Rates
    calculateProjectBurnRate(projectId: string): Promise<{ totalHours: number; totalCost: number }>;
  
    // Staff & HR
    getStaff(): Promise<Staff[]>;
    getStaffHistory(staffId: string): Promise<StaffHistory[]>;
    // Retrieves the specific staff configuration (rate, capacity) for a specific point in time
    getStaffConfigForDate(staffId: string, date: string): Promise<StaffHistory | undefined>;
    getTeams(): Promise<Team[]>;
    getLeaveRequests(): Promise<LeaveRequest[]>;
    getStaffAllowances(staffId?: string): Promise<LeaveAllowance[]>;
    updateStaffAllowance(staffId: string, allowance: LeaveAllowance): Promise<void>;
    addLeaveRequest(req: LeaveRequest): Promise<LeaveRequest>;
    updateLeaveRequest(req: LeaveRequest): Promise<LeaveRequest>; // New
    deleteLeaveRequest(id: string): Promise<void>; // New
  
    // Admin / Management
    addTeam(team: Team): Promise<Team>;
    updateTeam(team: Team): Promise<Team>;
    deleteTeam(id: string): Promise<void>;
    addStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff>;
    updateStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff>;
    updateStaffProfile(staffId: string, updates: Partial<Staff>): Promise<void>;
    updateUidMapping(uid: string, staffId: string): Promise<void>;
    deleteStaff(id: string): Promise<void>;

    // Locations
    getRegions(): Promise<Region[]>;
    addRegion(region: Region): Promise<Region>;
    updateRegion(region: Region): Promise<Region>; // New
    deleteRegion(id: string): Promise<void>;
    getOffices(): Promise<Office[]>;
    addOffice(office: Office): Promise<Office>;
    updateOffice(office: Office): Promise<Office>; // New
    deleteOffice(id: string): Promise<void>;

    // Hardware
    getHardware(): Promise<HardwareItem[]>;
    addHardware(item: HardwareItem): Promise<HardwareItem>;
    updateHardware(item: HardwareItem): Promise<HardwareItem>;
    deleteHardware(id: string): Promise<void>;

    // Resourcing & Time
    getAllocations(): Promise<Allocation[]>;
    getAllocationsByProject(projectId: string): Promise<Allocation[]>;
    addAllocation(alloc: Allocation): Promise<Allocation>;
    updateAllocation(alloc: Allocation): Promise<Allocation>;
    deleteAllocation(id: string): Promise<void>;
    getTimesheets(): Promise<Timesheet[]>;
  
    // Commercials
    getSectors(): Promise<Sector[]>;
    addSector(sector: Sector): Promise<Sector>;
    updateSector(sector: Sector): Promise<Sector>;
    deleteSector(id: string): Promise<void>;
    getQuotesByProject(projectId: string): Promise<Quote[]>;
    getQuoteById(id: string): Promise<Quote | undefined>; // New Method
    addQuote(quote: Quote): Promise<Quote>;
    updateQuote(quote: Quote): Promise<Quote>;
    getQuoteTemplates(): Promise<QuoteTemplate[]>; // New Template Method
    
    // Roles (formerly Rate Cards)
    getRoles(date: string): Promise<StaffRole[]>;
    addRole(item: StaffRole): Promise<StaffRole>;
    updateRole(item: StaffRole): Promise<StaffRole>;
    deleteRole(id: string): Promise<void>;

    // Permissions
    getPermissions(): Promise<Permission[]>;
    addPermission(permission: Permission): Promise<Permission>;
    updatePermission(permission: Permission): Promise<Permission>;
    deletePermission(id: string): Promise<void>;

    // Media
    uploadProfilePicture(staffId: string, file: File): Promise<string>;

    // System
    seedDatabase(data: any): Promise<void>;
    wipeDatabase(): Promise<void>;
  }
