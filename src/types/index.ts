
export type Sector = {
  id: string;
  name: string;
  archived?: boolean;
};

export type ClientType = 'Company' | 'Person';

export type ClientContact = {
  id: string;
  name: string;
  role: string;
  email: string;
  phone?: string;
  isPrimary: boolean;
  archived?: boolean;
};

export type Client = {
  id: string;
  name: string;
  type: ClientType; // New field
  sectorId: string;
  contactEmail: string; // Acts as main generic email or personal email
  contacts: ClientContact[]; // New field for key contacts
  status: 'Active' | 'Prospect';
  ownerIds: string[]; // List of Staff IDs who manage this account
};

export type EngagementType = 'Meeting' | 'Call' | 'Email' | 'Workshop' | 'Other';

export type Engagement = {
  id: string;
  clientId: string;
  date: string; // ISO Date
  type: EngagementType;
  subject: string;
  notes: string;
  internalAttendeeIds: string[];
  externalAttendeeNames: string[];
  actionItems?: string;
};

// New Location Types
export type Region = {
  id: string;
  name: string;
  archived?: boolean;
};

export type Office = {
  id: string;
  name: string;
  regionId: string;
  archived?: boolean;
};

export type Team = {
  id: string;
  name: string;
  archived?: boolean;
};

export type PermissionId = 
  | 'dashboard' 
  | 'crm' | 'manage_crm'
  | 'engagements' | 'manage_engagements'
  | 'projects' | 'manage_projects' 
  | 'resources' | 'manage_resources'
  | 'view_hardware' | 'checkout_hardware' | 'manage_hardware'
  | 'leave' | 'approve_leave'
  | 'admin'
  | 'view_financials';

export type SystemPermission = {
  id: PermissionId;
  label: string;
};

export type Permission = {
  id: string;
  name: string;
  permissions: PermissionId[]; // List of permitted page IDs
  archived?: boolean;
};

export type LeaveAllowance = {
  year: number;
  base: number;
  brought: number;
  sold: number;
  carryOver: number;
};

export type Staff = {
  id: string;
  fullName: string;
  email: string;
  teamId: string;
  officeId: string; // New Field: Staff location
  lineManagerId?: string; // New Field: Approval hierarchy
  allowances?: LeaveAllowance[]; // Optional for seeding purposes
  permissionId?: string; // New Field: Link to Permission
  jobTitle: string;
  avatarUrl?: string;
  workingDays: number[]; // 1 = Monday, 5 = Friday
  startDate: string; // ISO Date: Employment start
  endDate?: string; // ISO Date: Employment end (if archived/left)
  archived?: boolean; // New Field to handle soft deletion
  leaveStats?: { // New Field: Summary of leave for current year
    taken: number;
    pending: number;
    remaining: number;
  };
  leaveRequests?: LeaveRequest[]; // New Field: Full requests stored on staff for efficiency
};

// Hardware Types
export type HardwareType = 'Laptop' | 'Phone' | 'Tablet' | 'Monitor' | 'Accessory' | 'Other';
export type HardwareCondition = 'New' | 'Good' | 'Fair' | 'Poor' | 'Broken';

export type HardwareItem = {
  id: string;
  name: string;
  serialNumber: string;
  type: HardwareType;
  officeId: string; // Where it is currently located (or home base if checked out)
  assignedUserId?: string; // If set, it is Checked Out
  purchaseDate?: string;
  condition: HardwareCondition;
  archived?: boolean;
};

// New Temporal versioning for Staff
export type StaffHistory = {
  id: string;
  staffId: string;
  effectiveDate: string; // ISO Date String
  hourlyRate: number; // Cost rate to the agency
  weeklyCapacity: number;
  targetUtilization: number; // Decimal (e.g., 0.8 for 80%)
};

export type ProjectStatus = 'Lead' | 'Quoting' | 'With Client' | 'Active' | 'Closed';
export type ProjectClosureType = 'Won' | 'Lost' | 'Cancelled';

export type Project = {
  id: string;
  clientId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  totalBudgetValue: number; // Represents the Approved / Working Budget
  estimatedBudgetValue?: number; // Represents the Initial / Estimated Budget
  defaultUpliftMultiplier: number;
  isExternal?: boolean; // New Field: 8% Levy Flag
  color?: string; // New Field: Hex color for resource timeline
  // New Fields
  briefingNotes?: string;
  closeoutNotes?: string;
  closureType?: ProjectClosureType;
  closureReason?: string;
};

// Actual Project Expenses (distinct from Quote estimates)
export type ProjectExpense = {
  id: string;
  projectId: string;
  description: string;
  amount: number;
  date: string;
  category: 'Software' | 'Travel' | 'Equipment' | 'External' | 'Other';
};

export type AllocationStatus = 'Provisional' | 'Confirmed';
export type BillableType = 'Productive' | 'Investment';

export type Allocation = {
  id: string;
  projectId: string;
  staffId: string;
  hours: number; // Total hours for the entire block
  startDate: string; // ISO Date string YYYY-MM-DD
  endDate: string;   // ISO Date string YYYY-MM-DD
  status: AllocationStatus;
  billableType: BillableType;
  notes?: string; // New Field: Optional task description
};

// --- Role (formerly RateCard) Types ---

export type RateBand = 'Junior' | 'Mid' | 'Senior' | 'Director';

export type StaffRole = {
  id: string;
  roleName: string; 
  band: RateBand;
  hourlyRate: number;
  dailyRate?: number;
  effectiveDate: string;
  archived?: boolean; 
};

export type QuoteSection = {
  id: string;
  name: string;
};

export type QuoteLineItem = {
  id: string;
  roleId: string; 
  roleName: string;
  band: RateBand;
  hours: number;
  rate: number; 
  total: number;
  sectionId?: string; // New field for grouping
};

export type QuotePercentageItem = {
  id: string;
  roleId: string;
  roleName: string;
  band: RateBand;
  percentage: number; // e.g. 10 for 10%
  rate: number;
  // Calculated fields not strictly needed in DB but useful for UI types, 
  // but we usually calculate them on the fly. We'll store them for snapshots.
  calculatedHours: number;
  total: number;
};

export type QuoteExpense = {
  id: string;
  description: string;
  amount: number;
};

export type UpliftMultiplier = 1.6 | 1.8 | 2.0 | 2.2 | number;

export type QuoteConfig = {
  upliftMultiplier: UpliftMultiplier;
  // managementFeePercent: number; // Removed
  contingencyPercent: number;
  quoteDate: string;
};

export type Quote = {
  id: string;
  quoteGroupId: string; // Identifies a lineage of quote versions
  projectId: string;
  version: number;
  description: string;
  status: 'Draft' | 'Sent' | 'Approved' | 'Rejected';
  dateCreated: string;
  
  sections?: QuoteSection[]; // New field for ordering sections
  items: QuoteLineItem[];
  percentageItems: QuotePercentageItem[]; // New Field
  expenses: QuoteExpense[];
  config: QuoteConfig;
  
  baseLaborCost: number;
  percentageLaborCost: number; // New Field: cost of the % based items
  upliftedLaborCost: number; // (Base + Percentage) * Uplift
  totalExpenses: number;
  // managementFeeAmount: number; // Removed
  contingencyAmount: number;
  externalLevyAmount?: number; // New Field: 8% levy if external
  totalAmount: number;
};

// Template Structure
export type QuoteTemplate = {
  id: string;
  name: string;
  description: string;
  sections: QuoteSection[];
  items: QuoteLineItem[];
  percentageItems: QuotePercentageItem[];
  expenses: QuoteExpense[];
  defaultContingencyPercent: number;
};

export type LeaveType = 'Annual' | 'Sick' | 'Compassionate' | 'Bank Holiday' | 'Unpaid';

export type LeaveRequest = {
  id: string;
  staffId: string;
  startDate: string;
  endDate: string;
  totalHours: number; // CHANGED: Track exact hours
  leaveType: LeaveType;
  status: 'Pending' | 'Approved' | 'Rejected';
};

export type Timesheet = {
  id: string;
  projectId: string;
  staffId: string;
  date: string;
  hoursLogged: number;
};
