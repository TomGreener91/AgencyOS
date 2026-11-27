import type {
  NextStep,
  OrganisationRelationship,
  ResourceLink,
  ScoreSnapshot,
  StageChange,
} from './crm';

export * from './config';
export * from './crm';
export * from './scoring';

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
  /** @deprecated replaced by unitTypeId; removed in Task 26 */
  type?: ClientType;
  sectorId: string;
  contactEmail: string; // Acts as main generic email or personal email
  phone?: string;
  website?: string;
  headquarters?: string;
  /** @deprecated people live in stakeholders; removed in Task 26 */
  contacts?: ClientContact[];
  status: 'Active' | 'Prospect';
  ownerIds: string[]; // List of Staff IDs who manage this account
  parentId?: string;
  unitTypeId?: string;
  relationship?: OrganisationRelationship;
  marketId?: string;
  regionId?: string;
  tagIds?: string[];
  links?: ResourceLink[];
  latestScore?: ScoreSnapshot;
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type EngagementType = 'Meeting' | 'Call' | 'Email' | 'Workshop' | 'Other';

export type Engagement = {
  id: string;
  clientId: string;
  date: string; // ISO Date
  /** @deprecated replaced by typeId; removed in Task 26 */
  type?: EngagementType;
  subject: string;
  notes: string;
  internalAttendeeIds: string[];
  externalAttendeeNames: string[];
  /** @deprecated replaced by nextStep; removed in Task 26 */
  actionItems?: string;
  typeId?: string;
  stakeholderIds?: string[];
  opportunityIds?: string[];
  nextStep?: NextStep;
  stageChanges?: StageChange[];
  links?: ResourceLink[];
  alertAcknowledged?: boolean;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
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

export type PermissionAction = string;

export type PermissionId =
  | 'dashboard'
  | 'crm'
  | 'engagements'
  | 'projects'
  | 'resources'
  | 'hardware'
  | 'leave'
  | 'my_data'
  | 'admin';

export type PageAccess = {
  enabled: boolean;
  actions: {
    [key in PermissionAction]?: boolean;
  };
};

export type SystemPermission = {
  id: PermissionId;
  label: string;
  availableActions: PermissionAction[];
};

export type Permission = {
  id: string;
  name: string;
  access: {
    [key in PermissionId]?: PageAccess;
  };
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
  authUid?: string; // New: Firebase Auth UID
  teamId: string;
  officeId: string; // New Field: Staff location
  lineManagerId?: string; // New Field: Approval hierarchy
  leaveAllowances?: LeaveAllowance[]; // Optional for seeding purposes
  permissionIds?: string[]; // New Field: Link to Permissions
  jobTitle: string;
  avatarUrl?: string;
  workingDays: number[]; // 1 = Monday, 5 = Friday
  startDate: string; // ISO Date: Employment start
  endDate?: string; // ISO Date: Employment end (if archived/left)
  archived?: boolean; // New Field to handle soft deletion
  leaveStats?: {
    // New Field: Summary of leave for current year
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
  hourlyRate?: number; // Cost rate to the agency
  weeklyCapacity?: number;
  targetUtilization?: number; // Decimal (e.g., 0.8 for 80%)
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
  endDate: string; // ISO Date string YYYY-MM-DD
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
  staffId?: string; // New: Optional person selection
  hours: number;
  rate: number;
  total: number;
  sectionId?: string;
};

export type QuotePercentageItem = {
  id: string;
  roleId: string;
  roleName: string;
  band: RateBand;
  staffId?: string; // New: Optional person selection
  percentage: number; // e.g. 10 for 10%
  rate: number;
};

export type QuoteExpense = {
  id: string;
  description: string;
  amount: number;
};

export type UpliftMultiplier = number;

export type QuoteConfig = {
  upliftMultiplier: UpliftMultiplier;
  // managementFeePercent: number; // Removed
  contingencyPercent: number;
  quoteDate: string;
};

export type Quote = {
  id: string;
  quoteGroupId: string;
  projectId: string;
  version: number;
  description: string;
  status: 'Draft' | 'Sent' | 'Approved' | 'Rejected';
  dateCreated: string;

  sections?: QuoteSection[];
  items: QuoteLineItem[];
  percentageItems: QuotePercentageItem[];
  expenses: QuoteExpense[];
  config: QuoteConfig;

  externalLevyPercent?: number; // Store the percentage if applicable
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

export interface SelectOption {
  id: string;
  label: string;
  description?: string;
  subLabel?: string;
}
