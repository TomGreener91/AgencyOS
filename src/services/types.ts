import type {
  Allocation,
  Client,
  ConfigItem,
  ConfigListKey,
  SettingsDocKey,
  SettingsDocs,
  Engagement,
  HardwareItem,
  LeaveAllowance,
  LeaveRequest,
  Office,
  Opportunity,
  Permission,
  Project,
  ProjectExpense,
  ProjectStatus,
  Quote,
  QuoteTemplate,
  Region,
  ScoreSnapshot,
  ScoreSubject,
  Sector,
  Staff,
  StageHistoryEntry,
  Stakeholder,
  StaffHistory,
  StaffRole,
  Team,
  Timesheet,
} from '@/types';
import type { CrmWriteSet } from '@/utils/crmWrites';

export type StaffFinancialConfig = {
  hourlyRate: number;
  weeklyCapacity: number;
  targetUtilization: number;
};

export type StaffLeaveAllowanceRecord = LeaveAllowance & {
  staffId?: string;
};

export interface SeedDataset {
  CLIENTS?: Client[];
  ENGAGEMENTS?: Engagement[];
  STAFF?: Staff[];
  PROJECTS?: Project[];
  ALLOCATIONS?: Allocation[];
  QUOTE_TEMPLATES?: QuoteTemplate[];
  TIMESHEETS?: Timesheet[];
  LEAVE_REQUESTS?: LeaveRequest[];
  SECTORS?: Sector[];
  REGIONS?: Region[];
  OFFICES?: Office[];
  TEAMS?: Team[];
  PERMISSIONS?: Permission[];
  ROLES?: StaffRole[];
  HARDWARE?: HardwareItem[];
  QUOTES?: Quote[];
  PROJECT_EXPENSES?: ProjectExpense[];
  STAFF_HISTORY?: StaffHistory[];
  STAFF_HISTORY_MAP?: Record<string, StaffHistory[]>;
  CONFIG_LISTS?: Partial<Record<ConfigListKey, ConfigItem[]>>;
  SETTINGS?: Partial<SettingsDocs>;
  STAKEHOLDERS?: Stakeholder[];
  OPPORTUNITIES?: Opportunity[];
  STAGE_HISTORY?: StageHistoryEntry[];
  SCORES?: { subject: ScoreSubject; subjectId: string; snapshot: ScoreSnapshot }[];
}

export interface IDataProvider {
  // Clients
  getClients(): Promise<Client[]>;
  getClientById(id: string): Promise<Client | undefined>;
  addClient(client: Client): Promise<Client>;
  updateClient(client: Client): Promise<Client>;

  // Engagements
  getEngagementsByClient(clientId: string): Promise<Engagement[]>;
  getAllEngagements(): Promise<Engagement[]>;
  addEngagement(engagement: Engagement): Promise<Engagement>;

  // CRM relationships
  getStakeholders(): Promise<Stakeholder[]>;
  saveStakeholder(stakeholder: Stakeholder): Promise<Stakeholder>;
  updateStakeholder(
    stakeholder: Stakeholder,
    fields?: readonly (keyof Stakeholder)[],
  ): Promise<Stakeholder>;
  getOpportunities(): Promise<Opportunity[]>;
  saveOpportunity(opportunity: Opportunity): Promise<Opportunity>;
  getScores(subject: ScoreSubject, subjectId: string): Promise<ScoreSnapshot[]>;
  addScore(subject: ScoreSubject, subjectId: string, snapshot: ScoreSnapshot): Promise<void>;
  getAllStageHistory(): Promise<StageHistoryEntry[]>;
  commitCrmWriteSet(set: CrmWriteSet): Promise<void>;

  // Projects
  getProjects(): Promise<Project[]>;
  getProjectsByClient(clientId: string): Promise<Project[]>;
  getProjectById(id: string): Promise<Project | undefined>;
  addProject(project: Project): Promise<Project>;
  updateProject(project: Project): Promise<Project>;
  updateProjectStatus(id: string, status: ProjectStatus): Promise<Project | undefined>;

  // Project Expenses (Actuals)
  getProjectExpenses(projectId: string): Promise<ProjectExpense[]>;
  addProjectExpense(expense: ProjectExpense): Promise<ProjectExpense>;
  deleteProjectExpense(projectId: string, id: string): Promise<void>;

  // Financials & Burn Rate
  calculateProjectBurnRate(projectId: string): Promise<{ totalHours: number; totalCost: number }>;

  // Staff & HR
  getStaff(): Promise<Staff[]>;
  getStaffByEmail(email: string): Promise<Staff | undefined>;
  getStaffHistory(staffId: string): Promise<StaffHistory[]>;
  getStaffConfigForDate(staffId: string, date: string): Promise<StaffHistory | undefined>;
  getTeams(): Promise<Team[]>;
  getLeaveRequests(): Promise<LeaveRequest[]>;
  getLeaveRequestsByStaff(staffId: string): Promise<LeaveRequest[]>;
  getStaffAllowances(staffId?: string): Promise<StaffLeaveAllowanceRecord[]>;
  updateStaffAllowance(staffId: string, allowance: LeaveAllowance): Promise<void>;
  addLeaveRequest(req: LeaveRequest): Promise<LeaveRequest>;
  updateLeaveRequest(req: LeaveRequest): Promise<LeaveRequest>;
  deleteLeaveRequest(id: string): Promise<void>;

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
  updateRegion(region: Region): Promise<Region>;
  deleteRegion(id: string): Promise<void>;
  getOffices(): Promise<Office[]>;
  addOffice(office: Office): Promise<Office>;
  updateOffice(office: Office): Promise<Office>;
  deleteOffice(id: string): Promise<void>;

  // Hardware
  getHardware(): Promise<HardwareItem[]>;
  getHardwareByStaff(staffId: string): Promise<HardwareItem[]>;
  addHardware(item: HardwareItem): Promise<HardwareItem>;
  updateHardware(item: HardwareItem): Promise<HardwareItem>;
  deleteHardware(id: string): Promise<void>;

  // Resourcing & Time
  getAllocations(): Promise<Allocation[]>;
  getAllocationsByProject(projectId: string): Promise<Allocation[]>;
  getAllocationsByStaff(staffId: string): Promise<Allocation[]>;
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
  getQuoteById(id: string): Promise<Quote | undefined>;
  addQuote(quote: Quote): Promise<Quote>;
  updateQuote(quote: Quote): Promise<Quote>;
  approveQuoteAndActivateProject(quote: Quote, project: Project): Promise<void>;
  getQuoteTemplates(): Promise<QuoteTemplate[]>;

  // Config lists & settings
  getConfigList(key: ConfigListKey): Promise<ConfigItem[]>;
  saveConfigItem(key: ConfigListKey, item: ConfigItem): Promise<ConfigItem>;
  archiveConfigItem(key: ConfigListKey, id: string, archived: boolean): Promise<void>;
  reorderConfigList(key: ConfigListKey, orderedIds: string[]): Promise<void>;
  getSettingsDoc<K extends SettingsDocKey>(key: K): Promise<SettingsDocs[K] | undefined>;
  saveSettingsDoc<K extends SettingsDocKey>(key: K, value: SettingsDocs[K]): Promise<void>;

  // Roles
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
  seedDatabase(data: SeedDataset): Promise<void>;
  wipeDatabase(): Promise<void>;
}
