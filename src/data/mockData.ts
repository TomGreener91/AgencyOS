
import { Sector, Client, Team, Staff, Project, Allocation, LeaveRequest, Timesheet, Quote, RateCardItem, StaffHistory, Engagement, QuoteTemplate, Region, Office, HardwareItem } from '../types';

// --- SECTORS ---
export const SECTORS: Sector[] = [
  { id: 'sec_tech', name: 'Technology' },
  { id: 'sec_retail', name: 'Retail' },
  { id: 'sec_fin', name: 'Finance' },
  { id: 'sec_health', name: 'Healthcare' },
];

// --- LOCATIONS ---
export const REGIONS: Region[] = [
    { id: 'reg_uk', name: 'UK & Europe' },
    { id: 'reg_usa', name: 'North America' }
];

export const OFFICES: Office[] = [
    { id: 'off_lon', name: 'London', regionId: 'reg_uk' },
    { id: 'off_man', name: 'Manchester', regionId: 'reg_uk' },
    { id: 'off_ny', name: 'New York', regionId: 'reg_usa' }
];

// --- TEAMS (6 Teams) ---
export const TEAMS: Team[] = [
  { id: 'team_strat', name: 'Strategy' },
  { id: 'team_create', name: 'Creative & Design' },
  { id: 'team_eng', name: 'Engineering' },
  { id: 'team_motion', name: 'Motion' },
  { id: 'team_social', name: 'Social Media' },
  { id: 'team_cs', name: 'Client Services' },
];

// --- STAFF (10 Members) ---
// Note: Allowances are now in hours. e.g. 25 days * 8 hours = 200 hours.
export const STAFF: Staff[] = [
  { 
    id: 'st_10', fullName: 'Ron Swanson', email: 'ron@agency.com', teamId: 'team_cs', officeId: 'off_man', jobTitle: 'Project Director', workingDays: [1, 2, 3, 4], systemRole: 'Admin', 
    allowances: [{ year: 2025, hours: 240 }, { year: 2026, hours: 240 }], startDate: '2024-01-01'
  },
  { 
    id: 'st_9', fullName: 'Leslie Knope', email: 'leslie@agency.com', teamId: 'team_cs', officeId: 'off_lon', jobTitle: 'Account Director', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_10', systemRole: 'User', 
    allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-01-01'
  },
  
  { id: 'st_1', fullName: 'Sarah Jenkins', email: 'sarah@agency.com', teamId: 'team_strat', officeId: 'off_lon', jobTitle: 'Strategy Director', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_9', systemRole: 'User', allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-03-01' },
  { id: 'st_2', fullName: 'Mike Ross', email: 'mike@agency.com', teamId: 'team_create', officeId: 'off_man', jobTitle: 'Senior Designer', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_9', systemRole: 'User', allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-02-15' },
  { id: 'st_3', fullName: 'Jessica Pearson', email: 'jessica@agency.com', teamId: 'team_create', officeId: 'off_lon', jobTitle: 'Creative Director', workingDays: [1, 2, 3, 4], lineManagerId: 'st_10', systemRole: 'User', allowances: [{ year: 2025, hours: 224 }, { year: 2026, hours: 224 }], startDate: '2023-06-01' },
  { id: 'st_4', fullName: 'Tom Haverford', email: 'tom@agency.com', teamId: 'team_eng', officeId: 'off_ny', jobTitle: 'Lead Developer', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_9', systemRole: 'User', allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-01-01' },
  { id: 'st_5', fullName: 'Ben Wyatt', email: 'ben@agency.com', teamId: 'team_eng', officeId: 'off_ny', jobTitle: 'Frontend Dev', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_4', systemRole: 'User', allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-05-01' },
  { id: 'st_6', fullName: 'Andy Dwyer', email: 'andy@agency.com', teamId: 'team_motion', officeId: 'off_lon', jobTitle: 'Motion Designer', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_9', systemRole: 'User', allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-04-01' },
  { id: 'st_7', fullName: 'April Ludgate', email: 'april@agency.com', teamId: 'team_social', officeId: 'off_man', jobTitle: 'Social Manager', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_9', systemRole: 'User', allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-01-01' },
  { id: 'st_8', fullName: 'Donna Meagle', email: 'donna@agency.com', teamId: 'team_social', officeId: 'off_ny', jobTitle: 'Content Creator', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_9', systemRole: 'User', allowances: [{ year: 2025, hours: 200 }, { year: 2026, hours: 200 }], startDate: '2024-01-01' },
];

// --- HARDWARE ---
export const HARDWARE: HardwareItem[] = [
  { id: 'hw_1', name: 'MacBook Pro 16"', serialNumber: 'FVFXL123', type: 'Laptop', officeId: 'off_lon', assignedUserId: 'st_1', condition: 'Good', purchaseDate: '2024-01-15' },
  { id: 'hw_2', name: 'MacBook Pro 14"', serialNumber: 'FVFXL456', type: 'Laptop', officeId: 'off_man', assignedUserId: 'st_2', condition: 'New', purchaseDate: '2024-02-20' },
  { id: 'hw_3', name: 'Dell UltraSharp 27"', serialNumber: 'DL-998877', type: 'Monitor', officeId: 'off_lon', condition: 'Good', purchaseDate: '2023-11-10' },
  { id: 'hw_4', name: 'iPad Pro 12.9"', serialNumber: 'AP-IPAD-01', type: 'Tablet', officeId: 'off_ny', assignedUserId: 'st_4', condition: 'Good', purchaseDate: '2024-01-05' },
  { id: 'hw_5', name: 'iPhone 15 Pro (Test Device)', serialNumber: 'AP-IPHN-99', type: 'Phone', officeId: 'off_man', condition: 'New', purchaseDate: '2024-03-01' },
  { id: 'hw_6', name: 'MacBook Air M2', serialNumber: 'FVFXL789', type: 'Laptop', officeId: 'off_lon', condition: 'Fair', purchaseDate: '2023-01-15' },
  { id: 'hw_7', name: 'Magic Mouse 2', serialNumber: 'MM-001', type: 'Accessory', officeId: 'off_lon', assignedUserId: 'st_1', condition: 'Good' },
];

// --- RATES ---
export const RATE_CARDS: RateCardItem[] = [
  { id: 'rc_1', roleName: 'Strategy Director', band: 'Director', hourlyRate: 200, dailyRate: 1600, effectiveDate: '2025-01-01' },
  { id: 'rc_2', roleName: 'Creative Director', band: 'Director', hourlyRate: 180, dailyRate: 1440, effectiveDate: '2025-01-01' },
  { id: 'rc_3', roleName: 'Senior Designer', band: 'Senior', hourlyRate: 140, dailyRate: 1120, effectiveDate: '2025-01-01' },
  { id: 'rc_4', roleName: 'Lead Developer', band: 'Senior', hourlyRate: 160, dailyRate: 1280, effectiveDate: '2025-01-01' },
  { id: 'rc_5', roleName: 'Frontend Dev', band: 'Mid', hourlyRate: 110, dailyRate: 880, effectiveDate: '2025-01-01' },
  { id: 'rc_6', roleName: 'Motion Designer', band: 'Mid', hourlyRate: 120, dailyRate: 960, effectiveDate: '2025-01-01' },
  { id: 'rc_7', roleName: 'Social Manager', band: 'Mid', hourlyRate: 100, dailyRate: 800, effectiveDate: '2025-01-01' },
  { id: 'rc_8', roleName: 'Content Creator', band: 'Junior', hourlyRate: 80, dailyRate: 640, effectiveDate: '2025-01-01' },
  { id: 'rc_9', roleName: 'Account Director', band: 'Senior', hourlyRate: 150, dailyRate: 1200, effectiveDate: '2025-01-01' },
  { id: 'rc_10', roleName: 'Project Director', band: 'Director', hourlyRate: 170, dailyRate: 1360, effectiveDate: '2025-01-01' },
];

// --- STAFF HISTORY (Costs) ---
export const STAFF_HISTORY: StaffHistory[] = STAFF.map(s => ({
    id: `hist_${s.id}`,
    staffId: s.id,
    effectiveDate: '2025-01-01',
    hourlyRate: 50, // Simplified internal cost base
    weeklyCapacity: 40,
    targetUtilization: 0.8
}));

// --- CLIENTS ---
export const CLIENTS: Client[] = [
  { 
    id: 'cl_tech', 
    name: 'TechCorp Industries', 
    type: 'Company',
    sectorId: 'sec_tech', 
    contactEmail: 'contact@techcorp.com', 
    status: 'Active', 
    ownerIds: ['st_9', 'st_1'],
    contacts: [{ id: 'cc_1', name: 'Elon M.', role: 'CEO', email: 'e@techcorp.com', isPrimary: true }]
  },
  { 
    id: 'cl_retail', 
    name: 'RetailGiant Ltd', 
    type: 'Company',
    sectorId: 'sec_retail', 
    contactEmail: 'marketing@retailgiant.com', 
    status: 'Active', 
    ownerIds: ['st_9', 'st_10'],
    contacts: [{ id: 'cc_2', name: 'Jeff B.', role: 'CMO', email: 'j@retail.com', isPrimary: true }]
  },
  { 
    id: 'cl_fin', 
    name: 'FinancePlus Bank', 
    type: 'Company',
    sectorId: 'sec_fin', 
    contactEmail: 'procurement@finplus.com', 
    status: 'Active', 
    ownerIds: ['st_10'],
    contacts: []
  },
  { 
    id: 'cl_health', 
    name: 'MediCare Systems', 
    type: 'Company',
    sectorId: 'sec_health', 
    contactEmail: 'info@medicare.org', 
    status: 'Prospect', 
    ownerIds: ['st_1'],
    contacts: []
  }
];

// --- PROJECTS (Sep 2025 - Mar 2026) ---
export const PROJECTS: Project[] = [
  // 1. Completed Project (Sep - Nov)
  { 
    id: 'prj_1', 
    clientId: 'cl_tech', 
    name: 'Q4 Brand Audit', 
    description: 'Comprehensive brand review.', 
    status: 'Closed', 
    closureType: 'Won',
    startDate: '2025-09-01', 
    dueDate: '2025-11-30', 
    totalBudgetValue: 45000, 
    estimatedBudgetValue: 45000, 
    defaultUpliftMultiplier: 1.6, 
    color: '#10b981',
    closureReason: 'Delivered successfully on time.'
  },
  
  // 2. Completed Project (Oct - Dec)
  { 
    id: 'prj_2', 
    clientId: 'cl_retail', 
    name: 'Holiday Campaign 2025', 
    description: 'Christmas social & digital push.', 
    status: 'Closed', 
    closureType: 'Won',
    startDate: '2025-10-15', 
    dueDate: '2025-12-20', 
    totalBudgetValue: 85000, 
    estimatedBudgetValue: 80000, 
    defaultUpliftMultiplier: 1.8, 
    color: '#f43f5e'
  },

  // 3. Active (In Process) (Nov - Mar)
  { 
    id: 'prj_3', 
    clientId: 'cl_retail', 
    name: 'E-Commerce Platform Rebuild', 
    description: 'Frontend overhaul.', 
    status: 'Active', 
    startDate: '2025-11-01', 
    dueDate: '2026-03-15', 
    totalBudgetValue: 150000, 
    estimatedBudgetValue: 150000, 
    defaultUpliftMultiplier: 2.0, 
    color: '#3b82f6'
  },

  // 4. Active (In Process) (Dec - Feb)
  { 
    id: 'prj_4', 
    clientId: 'cl_fin', 
    name: 'Corporate Explainer Video', 
    description: 'Motion graphics for internal comms.', 
    status: 'Active', 
    startDate: '2025-12-01', 
    dueDate: '2026-02-28', 
    totalBudgetValue: 35000, 
    estimatedBudgetValue: 35000, 
    defaultUpliftMultiplier: 1.6, 
    color: '#8b5cf6'
  },

  // 5. Cancelled (Jan)
  { 
    id: 'prj_5', 
    clientId: 'cl_tech', 
    name: 'Q1 Innovation Workshop', 
    description: 'Product ideation sprint.', 
    status: 'Closed', 
    closureType: 'Cancelled',
    closureReason: 'Budget Constraints: Client cut budget for Q1 innovation.',
    startDate: '2026-01-10', 
    dueDate: '2026-01-25', 
    totalBudgetValue: 12000, 
    estimatedBudgetValue: 12000, 
    defaultUpliftMultiplier: 1.6, 
    color: '#94a3b8'
  },

  // 6. Quoting (Feb - Mar)
  { 
    id: 'prj_6', 
    clientId: 'cl_fin', 
    name: '2026 Strategy Roadmap', 
    description: 'Annual strategic planning.', 
    status: 'Quoting', 
    startDate: '2026-02-01', 
    dueDate: '2026-03-30', 
    totalBudgetValue: 0, 
    estimatedBudgetValue: 25000, 
    defaultUpliftMultiplier: 2.0, 
    color: '#f59e0b'
  },

  // 7. Signed Off / Not Started (Future Start: Feb 15)
  { 
    id: 'prj_7', 
    clientId: 'cl_retail', 
    name: 'Spring Social Assets', 
    description: 'Production of static and motion assets.', 
    status: 'Active', 
    startDate: '2026-02-15', 
    dueDate: '2026-03-31', 
    totalBudgetValue: 20000, 
    estimatedBudgetValue: 20000, 
    defaultUpliftMultiplier: 1.6, 
    color: '#ec4899'
  },
  
  // 8. Lead (Pipeline)
  { 
    id: 'prj_8', 
    clientId: 'cl_health', 
    name: 'Website Audit', 
    description: 'Performance and accessibility review.', 
    status: 'Lead', 
    startDate: '2026-03-01', 
    dueDate: '2026-03-15', 
    totalBudgetValue: 0, 
    estimatedBudgetValue: 8000, 
    defaultUpliftMultiplier: 1.6, 
    color: '#6366f1'
  }
];

// --- ALLOCATIONS ---
// Mapping staff to projects based on dates and roles
export const ALLOCATIONS: Allocation[] = [
  // 1. Q4 Brand Audit (Sep-Nov) - Sarah (Strat) & Mike (Design)
  { id: 'al_1', projectId: 'prj_1', staffId: 'st_1', hours: 40, startDate: '2025-09-01', endDate: '2025-09-30', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_2', projectId: 'prj_1', staffId: 'st_2', hours: 80, startDate: '2025-10-01', endDate: '2025-11-15', status: 'Confirmed', billableType: 'Billable' },
  
  // 2. Holiday Campaign (Oct-Dec) - Jessica (Creative) & April (Social) & Donna (Content)
  { id: 'al_3', projectId: 'prj_2', staffId: 'st_3', hours: 60, startDate: '2025-10-15', endDate: '2025-11-30', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_4', projectId: 'prj_2', staffId: 'st_7', hours: 100, startDate: '2025-11-01', endDate: '2025-12-20', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_5', projectId: 'prj_2', staffId: 'st_8', hours: 80, startDate: '2025-11-01', endDate: '2025-12-15', status: 'Confirmed', billableType: 'Billable' },

  // 3. E-Comm Platform (Nov-Mar) - Tom (Lead Dev) & Ben (FE Dev) & Mike (Design)
  { id: 'al_6', projectId: 'prj_3', staffId: 'st_4', hours: 300, startDate: '2025-11-01', endDate: '2026-03-15', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_7', projectId: 'prj_3', staffId: 'st_5', hours: 300, startDate: '2025-11-15', endDate: '2026-03-15', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_8', projectId: 'prj_3', staffId: 'st_2', hours: 100, startDate: '2025-11-01', endDate: '2026-01-31', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_9', projectId: 'prj_3', staffId: 'st_10', hours: 50, startDate: '2025-11-01', endDate: '2026-03-15', status: 'Confirmed', billableType: 'Non-Billable', notes: 'Project Oversight' },

  // 4. Corporate Video (Dec-Feb) - Andy (Motion) & Leslie (Account)
  { id: 'al_10', projectId: 'prj_4', staffId: 'st_6', hours: 120, startDate: '2025-12-01', endDate: '2026-02-20', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_11', projectId: 'prj_4', staffId: 'st_9', hours: 20, startDate: '2025-12-01', endDate: '2026-02-28', status: 'Confirmed', billableType: 'Billable' },

  // 5. Cancelled Workshop (Jan) - Sarah (Strat) - Was confirmed then cancelled
  { id: 'al_12', projectId: 'prj_5', staffId: 'st_1', hours: 10, startDate: '2026-01-10', endDate: '2026-01-15', status: 'Confirmed', billableType: 'Billable' },

  // 6. Strategy Roadmap (Quoting - Feb-Mar) - Sarah (Strat) - Provisional
  { id: 'al_13', projectId: 'prj_6', staffId: 'st_1', hours: 60, startDate: '2026-02-01', endDate: '2026-03-30', status: 'Provisional', billableType: 'Billable' },

  // 7. Spring Assets (Future Active - Feb-Mar) - Mike (Design) & Donna (Content)
  { id: 'al_14', projectId: 'prj_7', staffId: 'st_2', hours: 40, startDate: '2026-02-15', endDate: '2026-03-15', status: 'Confirmed', billableType: 'Billable' },
  { id: 'al_15', projectId: 'prj_7', staffId: 'st_8', hours: 40, startDate: '2026-02-20', endDate: '2026-03-31', status: 'Confirmed', billableType: 'Billable' },
];

// --- ENGAGEMENTS ---
export const ENGAGEMENTS: Engagement[] = [
  { id: 'eng_1', clientId: 'cl_tech', date: '2025-08-15', type: 'Meeting', subject: 'Q4 Planning', notes: 'Initial scope for audit discussed.', internalAttendeeIds: ['st_1', 'st_9'], externalAttendeeNames: ['Elon M.'], actionItems: 'Send Proposal' },
  { id: 'eng_2', clientId: 'cl_retail', date: '2025-10-01', type: 'Call', subject: 'Holiday Kickoff', notes: 'Creative brief confirmed.', internalAttendeeIds: ['st_3', 'st_10'], externalAttendeeNames: ['Jeff B.'] },
  { id: 'eng_3', clientId: 'cl_fin', date: '2025-11-20', type: 'Email', subject: 'Video Stylescapes', notes: 'Client approved option B.', internalAttendeeIds: ['st_6', 'st_9'], externalAttendeeNames: ['Procurement'] },
  { id: 'eng_4', clientId: 'cl_tech', date: '2026-01-08', type: 'Call', subject: 'Cancellation Notice', notes: 'Client informed us of budget cuts for the workshop.', internalAttendeeIds: ['st_1'], externalAttendeeNames: ['Elon M.'] },
];

// --- QUOTES ---
// Just one sample quote to make the UI populated
export const QUOTES: Quote[] = [
  { 
    id: 'qt_1', 
    quoteGroupId: 'qg_1',
    projectId: 'prj_3', 
    version: 1, 
    description: 'E-Comm Rebuild Estimate', 
    status: 'Approved', 
    dateCreated: '2025-10-25',
    items: [
      { id: 'qi_1', roleId: 'rc_4', roleName: 'Lead Developer', band: 'Senior', hours: 300, rate: 160, total: 48000, sectionId: 'sec_dev' },
      { id: 'qi_2', roleId: 'rc_5', roleName: 'Frontend Dev', band: 'Mid', hours: 300, rate: 110, total: 33000, sectionId: 'sec_dev' }
    ],
    sections: [{ id: 'sec_dev', name: 'Development' }],
    percentageItems: [],
    expenses: [],
    config: { upliftMultiplier: 2.0, contingencyPercent: 10, quoteDate: '2025-10-25' },
    baseLaborCost: 81000,
    percentageLaborCost: 0,
    upliftedLaborCost: 162000,
    totalExpenses: 0,
    contingencyAmount: 16200,
    totalAmount: 178200 // Roughly matches budget
  }
];

export const LEAVE_REQUESTS: LeaveRequest[] = [
  { id: 'lv_1', staffId: 'st_4', startDate: '2025-12-24', endDate: '2026-01-02', totalHours: 64, leaveType: 'Annual', status: 'Approved' },
  { id: 'lv_2', staffId: 'st_7', startDate: '2025-12-20', endDate: '2025-12-31', totalHours: 72, leaveType: 'Annual', status: 'Pending' },
];

export const TIMESHEETS: Timesheet[] = []; // Empty for now

export const QUOTE_TEMPLATES: QuoteTemplate[] = [
  {
    id: 'tpl_standard',
    name: 'Standard Project',
    description: 'Basic setup with Strategy, Design, and Dev.',
    sections: [{ id: 's1', name: 'Discovery' }, { id: 's2', name: 'Execution' }],
    items: [
      { id: 'ti_1', roleId: 'rc_1', roleName: 'Strategy Director', band: 'Director', hours: 10, rate: 200, total: 2000, sectionId: 's1' },
      { id: 'ti_2', roleId: 'rc_3', roleName: 'Senior Designer', band: 'Senior', hours: 20, rate: 140, total: 2800, sectionId: 's2' }
    ],
    percentageItems: [],
    expenses: [],
    defaultContingencyPercent: 5
  }
];
