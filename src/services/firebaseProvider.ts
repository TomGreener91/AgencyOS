
import { IDataProvider, StaffFinancialConfig } from './types';
import { 
  Client, Project, Staff, StaffHistory, Allocation, LeaveRequest, 
  Quote, RateCardItem, Team, Sector, Timesheet, ProjectStatus, Engagement, ProjectExpense, QuoteTemplate, Region, Office, HardwareItem
} from '../types';

export class FirebaseDataProvider implements IDataProvider {
  constructor() {
    console.log("Firebase Provider Initialized (Not implemented)");
  }

  // Fallback / Not Implemented stubs
  async getClients(): Promise<Client[]> { return []; }
  async getClientById(id: string): Promise<Client | undefined> { return undefined; }
  async addClient(client: Client): Promise<Client> { throw new Error("Not implemented"); }
  async updateClient(client: Client): Promise<Client> { throw new Error("Not implemented"); }

  // Engagements
  async getEngagementsByClient(clientId: string): Promise<Engagement[]> { return []; }
  async getAllEngagements(): Promise<Engagement[]> { return []; }
  async addEngagement(engagement: Engagement): Promise<Engagement> { throw new Error("Not implemented"); }

  async getProjects(): Promise<Project[]> { return []; }
  async getProjectsByClient(clientId: string): Promise<Project[]> { return []; }
  async getProjectById(id: string): Promise<Project | undefined> { return undefined; }
  async addProject(project: Project): Promise<Project> { throw new Error("Not implemented"); }
  async updateProject(project: Project): Promise<Project> { throw new Error("Not implemented"); }
  async updateProjectStatus(id: string, status: ProjectStatus): Promise<Project | undefined> { return undefined; }

  // Project Expenses
  async getProjectExpenses(projectId: string): Promise<ProjectExpense[]> { return []; }
  async addProjectExpense(expense: ProjectExpense): Promise<ProjectExpense> { throw new Error("Not implemented"); }
  async deleteProjectExpense(id: string): Promise<void> { throw new Error("Not implemented"); }

  async calculateProjectBurnRate(projectId: string): Promise<{ totalHours: number; totalCost: number }> {
    return { totalHours: 0, totalCost: 0 };
  }

  async getStaff(): Promise<Staff[]> { return []; }
  async getStaffHistory(): Promise<StaffHistory[]> { return []; }
  async getStaffConfigForDate(staffId: string, date: string): Promise<StaffHistory | undefined> { return undefined; }
  
  async getTeams(): Promise<Team[]> { return []; }
  async getLeaveRequests(): Promise<LeaveRequest[]> { return []; }
  async addLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> { throw new Error("Not implemented"); }
  async updateLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> { throw new Error("Not implemented"); }
  async deleteLeaveRequest(id: string): Promise<void> { throw new Error("Not implemented"); }

  // Admin
  async addTeam(team: Team): Promise<Team> { throw new Error("Not implemented"); }
  async updateTeam(team: Team): Promise<Team> { throw new Error("Not implemented"); }
  async addStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> { throw new Error("Not implemented"); }
  async updateStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> { throw new Error("Not implemented"); }

  // Locations
  async getRegions(): Promise<Region[]> { return []; }
  async addRegion(region: Region): Promise<Region> { throw new Error("Not implemented"); }
  async updateRegion(region: Region): Promise<Region> { throw new Error("Not implemented"); }
  async deleteRegion(id: string): Promise<void> { throw new Error("Not implemented"); }
  async getOffices(): Promise<Office[]> { return []; }
  async addOffice(office: Office): Promise<Office> { throw new Error("Not implemented"); }
  async updateOffice(office: Office): Promise<Office> { throw new Error("Not implemented"); }
  async deleteOffice(id: string): Promise<void> { throw new Error("Not implemented"); }

  // Hardware
  async getHardware(): Promise<HardwareItem[]> { return []; }
  async addHardware(item: HardwareItem): Promise<HardwareItem> { throw new Error("Not implemented"); }
  async updateHardware(item: HardwareItem): Promise<HardwareItem> { throw new Error("Not implemented"); }
  async deleteHardware(id: string): Promise<void> { throw new Error("Not implemented"); }

  async getAllocations(): Promise<Allocation[]> { return []; }
  async getAllocationsByProject(projectId: string): Promise<Allocation[]> { return []; }
  async addAllocation(alloc: Allocation): Promise<Allocation> { throw new Error("Not implemented"); }
  async updateAllocation(alloc: Allocation): Promise<Allocation> { throw new Error("Not implemented"); }
  async deleteAllocation(id: string): Promise<void> { throw new Error("Not implemented"); }
  async getTimesheets(): Promise<Timesheet[]> { return []; }

  async getSectors(): Promise<Sector[]> { return []; }
  async getQuotesByProject(projectId: string): Promise<Quote[]> { return []; }
  async getQuoteById(id: string): Promise<Quote | undefined> { return undefined; }
  async addQuote(quote: Quote): Promise<Quote> { throw new Error("Not implemented"); }
  async updateQuote(quote: Quote): Promise<Quote> { throw new Error("Not implemented"); }
  async getQuoteTemplates(): Promise<QuoteTemplate[]> { return []; }
  
  async getRateCards(date: string): Promise<RateCardItem[]> { return []; }
  async addRateCardItem(item: RateCardItem): Promise<RateCardItem> { throw new Error("Not implemented"); }
  async updateRateCardItem(item: RateCardItem): Promise<RateCardItem> { throw new Error("Not implemented"); }
  async deleteRateCardItem(id: string): Promise<void> { throw new Error("Not implemented"); }
}
