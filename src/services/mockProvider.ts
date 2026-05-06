
import { IDataProvider, StaffFinancialConfig } from './types';
import { 
  CLIENTS, PROJECTS, STAFF, STAFF_HISTORY, TEAMS, ALLOCATIONS, 
  LEAVE_REQUESTS, SECTORS, TIMESHEETS, QUOTES, ROLES, ENGAGEMENTS, QUOTE_TEMPLATES, REGIONS, OFFICES, HARDWARE
} from '../data/mockData';
import { 
  Client, Project, Staff, StaffHistory, Allocation, LeaveRequest, 
  Quote, StaffRole, Team, Sector, Timesheet, ProjectStatus, Engagement, ProjectExpense, QuoteTemplate, Region, Office, HardwareItem, Permission
} from '../types';

export class MockDataProvider implements IDataProvider {
  // In-memory state
  private clients = [...CLIENTS];
  private projects = [...PROJECTS];
  private staff = [...STAFF];
  private staffHistory = [...STAFF_HISTORY];
  private teams = [...TEAMS]; // Copied to local state for manipulation
  private allocations = [...ALLOCATIONS];
  private leaveRequests = [...LEAVE_REQUESTS];
  private quotes = [...QUOTES];
  private roles = [...ROLES];
  private timesheets = [...TIMESHEETS];
  private engagements = [...ENGAGEMENTS];
  private projectExpenses: ProjectExpense[] = []; // In-memory project expenses
  private quoteTemplates = [...QUOTE_TEMPLATES];
  private regions = [...REGIONS];
  private offices = [...OFFICES];
  private hardware = [...HARDWARE];
  private sectors = [...SECTORS];
  private permissions: Permission[] = [
    { id: 'role_admin', name: 'Administrator', permissions: ['dashboard', 'crm', 'engagements', 'projects', 'resources', 'view_hardware', 'manage_hardware', 'checkout_hardware', 'leave', 'admin'] },
    { id: 'role_user', name: 'Standard User', permissions: ['dashboard', 'crm', 'engagements', 'projects', 'resources', 'view_hardware', 'checkout_hardware', 'leave'] }
  ];

  async getClients(): Promise<Client[]> { return this.clients; }
  async getClientById(id: string): Promise<Client | undefined> {
    return this.clients.find(c => c.id === id);
  }
  async addClient(client: Client): Promise<Client> { 
    this.clients.push(client); 
    return client; 
  }
  async updateClient(client: Client): Promise<Client> {
    this.clients = this.clients.map(c => c.id === client.id ? client : c);
    return client;
  }

  // --- Engagements ---
  async getEngagementsByClient(clientId: string): Promise<Engagement[]> {
    return this.engagements.filter(e => e.clientId === clientId).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }
  async getAllEngagements(): Promise<Engagement[]> {
    return this.engagements;
  }
  async addEngagement(engagement: Engagement): Promise<Engagement> {
    this.engagements.push(engagement);
    return engagement;
  }

  // --- Projects ---
  async getProjects(): Promise<Project[]> { return this.projects; }
  async getProjectsByClient(clientId: string): Promise<Project[]> {
    return this.projects.filter(p => p.clientId === clientId);
  }
  async getProjectById(id: string): Promise<Project | undefined> { 
    return this.projects.find(p => p.id === id); 
  }
  async addProject(project: Project): Promise<Project> {
    this.projects.push(project);
    return project;
  }
  async updateProject(project: Project): Promise<Project> {
    this.projects = this.projects.map(p => p.id === project.id ? project : p);
    return project;
  }
  async updateProjectStatus(id: string, status: ProjectStatus): Promise<Project | undefined> {
    const p = this.projects.find(proj => proj.id === id);
    if (p) p.status = status;
    return p;
  }

  // --- Project Expenses ---
  async getProjectExpenses(projectId: string): Promise<ProjectExpense[]> {
    return this.projectExpenses.filter(e => e.projectId === projectId).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }
  async addProjectExpense(expense: ProjectExpense): Promise<ProjectExpense> {
    this.projectExpenses.push(expense);
    return expense;
  }
  async deleteProjectExpense(_projectId: string, id: string): Promise<void> {
    this.projectExpenses = this.projectExpenses.filter(e => e.id !== id);
  }

  // --- Temporal Logic Implementation ---

  async getStaffConfigForDate(staffId: string, dateStr: string): Promise<StaffHistory | undefined> {
    const targetDate = new Date(dateStr);
    
    // 1. Filter history for the specific staff member
    const history = this.staffHistory.filter(h => h.staffId === staffId);
    
    // 2. Find all records where effectiveDate <= targetDate
    const validRecords = history.filter(h => new Date(h.effectiveDate) <= targetDate);

    // 3. Sort by effectiveDate Descending (newest first)
    validRecords.sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime());

    // 4. Return the first record (most recent valid configuration)
    return validRecords.length > 0 ? validRecords[0] : undefined;
  }

  async calculateProjectBurnRate(projectId: string): Promise<{ totalHours: number; totalCost: number }> {
    // 1. Get Project settings for Uplift
    const project = this.projects.find(p => p.id === projectId);
    const uplift = project?.defaultUpliftMultiplier || 1.6;

    // 2. Get Productive Allocations for this project
    const projectAllocations = this.allocations.filter(a => a.projectId === projectId && a.billableType === 'Productive');
    
    let totalCost = 0; // Represents Total Productive Value Consumed
    let totalHours = 0;

    for (const alloc of projectAllocations) {
      // Get the cost of the staff member AT THE START of the allocation
      const config = await this.getStaffConfigForDate(alloc.staffId, alloc.startDate);
      
      const internalHourlyRate = config ? config.hourlyRate : 0;
      
      // Calculate Productive Value for this block
      // Formula: Hours * (Internal Rate * Project Uplift)
      // This represents the "Burn" against the budget.
      const allocationValue = alloc.hours * (internalHourlyRate * uplift);

      totalCost += allocationValue;
      totalHours += alloc.hours;
    }

    return { totalHours, totalCost };
  }

  // -------------------------------------

  async getStaff(): Promise<Staff[]> { return this.staff; }
  async getStaffHistory(staffId: string): Promise<StaffHistory[]> { return this.staffHistory.filter(h => h.staffId === staffId); }
  
  async getTeams(): Promise<Team[]> { return this.teams; }
  async getLeaveRequests(): Promise<LeaveRequest[]> { return this.leaveRequests; }
  
  async addLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    this.leaveRequests.push(req);
    return req;
  }
  async updateLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    this.leaveRequests = this.leaveRequests.map(r => r.id === req.id ? req : r);
    return req;
  }
  async deleteLeaveRequest(id: string): Promise<void> {
    this.leaveRequests = this.leaveRequests.filter(r => r.id !== id);
  }

  // --- Admin Methods ---

  async addTeam(team: Team): Promise<Team> {
    this.teams.push(team);
    return team;
  }

  async updateTeam(team: Team): Promise<Team> {
    this.teams = this.teams.map(t => t.id === team.id ? team : t);
    return team;
  }

  async deleteTeam(id: string): Promise<void> {
    this.teams = this.teams.map(t => t.id === id ? { ...t, archived: true } : t);
  }

  async addStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> {
    this.staff.push(staff);
    // Create initial history record
    const history: StaffHistory = {
      id: `hist_${Date.now()}`,
      staffId: staff.id,
      effectiveDate: new Date().toISOString().split('T')[0],
      ...config
    };
    this.staffHistory.push(history);
    return staff;
  }

  async updateStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> {
    // 1. Update basic info
    this.staff = this.staff.map(s => s.id === staff.id ? staff : s);

    // 2. Handle History
    // Logic: If there is already a record for TODAY, update it. Otherwise create a new one.
    const today = new Date().toISOString().split('T')[0];
    const existingToday = this.staffHistory.find(h => h.staffId === staff.id && h.effectiveDate === today);

    if (existingToday) {
      existingToday.hourlyRate = config.hourlyRate;
      existingToday.weeklyCapacity = config.weeklyCapacity;
      existingToday.targetUtilization = config.targetUtilization;
    } else {
      const history: StaffHistory = {
        id: `hist_${Date.now()}`,
        staffId: staff.id,
        effectiveDate: today,
        ...config
      };
      this.staffHistory.push(history);
    }

    return staff;
  }

  async deleteStaff(id: string): Promise<void> {
    this.staff = this.staff.map(s => s.id === id ? { ...s, archived: true } : s);
  }

  // --- Locations ---
  async getRegions(): Promise<Region[]> { return this.regions; }
  async addRegion(region: Region): Promise<Region> {
      this.regions.push(region);
      return region;
  }
  async updateRegion(region: Region): Promise<Region> {
      this.regions = this.regions.map(r => r.id === region.id ? region : r);
      return region;
  }
  async deleteRegion(id: string): Promise<void> {
      this.regions = this.regions.map(r => r.id === id ? { ...r, archived: true } : r);
  }

  async getOffices(): Promise<Office[]> { return this.offices; }
  async addOffice(office: Office): Promise<Office> {
      this.offices.push(office);
      return office;
  }
  async updateOffice(office: Office): Promise<Office> {
      this.offices = this.offices.map(o => o.id === office.id ? office : o);
      return office;
  }
  async deleteOffice(id: string): Promise<void> {
      this.offices = this.offices.map(o => o.id === id ? { ...o, archived: true } : o);
  }

  // --- Hardware ---
  async getHardware(): Promise<HardwareItem[]> { return this.hardware; }
  async addHardware(item: HardwareItem): Promise<HardwareItem> {
      this.hardware.push(item);
      return item;
  }
  async updateHardware(item: HardwareItem): Promise<HardwareItem> {
      this.hardware = this.hardware.map(h => h.id === item.id ? item : h);
      return item;
  }
  async deleteHardware(id: string): Promise<void> {
      this.hardware = this.hardware.map(h => h.id === id ? { ...h, archived: true } : h);
  }

  // ---------------------

  async getAllocations(): Promise<Allocation[]> { return this.allocations; }
  async getAllocationsByProject(projectId: string): Promise<Allocation[]> {
    return this.allocations.filter(a => a.projectId === projectId);
  }
  async addAllocation(alloc: Allocation): Promise<Allocation> {
    this.allocations.push(alloc);
    return alloc;
  }
  async updateAllocation(alloc: Allocation): Promise<Allocation> {
    this.allocations = this.allocations.map(a => a.id === alloc.id ? alloc : a);
    return alloc;
  }
  async deleteAllocation(id: string): Promise<void> {
    this.allocations = this.allocations.filter(a => a.id !== id);
  }
  
  async getTimesheets(): Promise<Timesheet[]> { return this.timesheets; }

  async getSectors(): Promise<Sector[]> { return this.sectors; }
  
  async addSector(sector: Sector): Promise<Sector> {
    this.sectors.push(sector);
    return sector;
  }

  async updateSector(sector: Sector): Promise<Sector> {
    this.sectors = this.sectors.map(s => s.id === sector.id ? sector : s);
    return sector;
  }

  async deleteSector(id: string): Promise<void> {
    this.sectors = this.sectors.map(s => s.id === id ? { ...s, archived: true } : s);
  }

  async getQuotesByProject(projectId: string): Promise<Quote[]> {
    if (projectId === 'all') return this.quotes;
    return this.quotes.filter(q => q.projectId === projectId);
  }
  async getQuoteById(id: string): Promise<Quote | undefined> {
    return this.quotes.find(q => q.id === id);
  }
  async addQuote(quote: Quote): Promise<Quote> {
    this.quotes.push(quote);
    return quote;
  }
  async updateQuote(quote: Quote): Promise<Quote> {
    this.quotes = this.quotes.map(q => q.id === quote.id ? quote : q);
    return quote;
  }
  async getQuoteTemplates(): Promise<QuoteTemplate[]> {
    return this.quoteTemplates;
  }
  
  // Roles
  async getRoles(date: string): Promise<StaffRole[]> {
    return this.roles;
  }
  async addRole(item: StaffRole): Promise<StaffRole> {
    this.roles.push(item);
    return item;
  }
  async updateRole(item: StaffRole): Promise<StaffRole> {
    this.roles = this.roles.map(rc => rc.id === item.id ? item : rc);
    return item;
  }
  async deleteRole(id: string): Promise<void> {
    // Archive instead of delete
    this.roles = this.roles.map(rc => rc.id === id ? { ...rc, archived: true } : rc);
  }

  // --- Permissions ---
  async getPermissions(): Promise<Permission[]> { return this.permissions; }
  async addPermission(permission: Permission): Promise<Permission> {
    this.permissions.push(permission);
    return permission;
  }
  async updatePermission(permission: Permission): Promise<Permission> {
    this.permissions = this.permissions.map(r => r.id === permission.id ? permission : r);
    return permission;
  }
  async deletePermission(id: string): Promise<void> {
    this.permissions = this.permissions.map(r => r.id === id ? { ...r, archived: true } : r);
  }

  async seedDatabase(data: any): Promise<void> {
    console.warn("Seeding not implemented for Mock provider");
  }

  async wipeDatabase(): Promise<void> {
      console.warn("Wipe not implemented for Mock provider");
  }
}
