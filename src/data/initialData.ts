import type {
  Sector,
  Organisation,
  Team,
  Staff,
  Project,
  Allocation,
  LeaveRequest,
  Timesheet,
  Quote,
  StaffRole,
  StaffHistory,
  ProjectExpense,
  QuoteTemplate,
  Region,
  Office,
  HardwareItem,
  Permission,
} from '../types';
import { CRM_ORGANISATIONS, PIPELINE_PROJECTS, PROJECT_RELATIONSHIPS } from './crmSeed';

// --- PERMISSIONS ---
export const PERMISSIONS: Permission[] = [
  {
    id: 'perm_admin',
    name: 'Administrator',
    access: {
      dashboard: { enabled: true, actions: { view: true } },
      my_data: { enabled: true, actions: { view: true, edit_avatar: true } },
      crm: {
        enabled: true,
        actions: {
          view: true,
          view_details: true,
          create_organisation: true,
          edit_organisation: true,
          archive_organisation: true,
          manage_contacts: true,
        },
      },
      touchpoints: {
        enabled: true,
        actions: { view: true, create: true, edit: true, delete: true },
      },
      projects: {
        enabled: true,
        actions: {
          view: true,
          create_project: true,
          edit_project: true,
          view_financials: true,
          create_quote: true,
          approve_quote: true,
          manage_templates: true,
        },
      },
      resources: {
        enabled: true,
        actions: { view: true, manage_allocations: true, view_financial_impact: true },
      },
      hardware: {
        enabled: true,
        actions: {
          view: true,
          allocate: true,
          manage_inventory: true,
          checkout: true,
          checkin: true,
        },
      },
      leave: {
        enabled: true,
        actions: {
          view_own: true,
          request_own: true,
          edit_own: true,
          view_reports: true,
          approve_reports: true,
          view_department: true,
          view_everyone: true,
          approve_everyone: true,
          manage_allowances: true,
        },
      },
      admin: {
        enabled: true,
        actions: {
          view: true,
          manage_teams: true,
          manage_staff: true,
          manage_locations: true,
          manage_roles: true,
          manage_permissions: true,
          manage_sectors: true,
          manage_config: true,
        },
      },
    },
  },
  {
    id: 'perm_manager',
    name: 'Team Manager',
    access: {
      dashboard: { enabled: true, actions: { view: true } },
      my_data: { enabled: true, actions: { view: true, edit_avatar: true } },
      crm: { enabled: true, actions: { view: true, view_details: true } },
      touchpoints: { enabled: true, actions: { view: true, create: true, edit: true } },
      projects: { enabled: true, actions: { view: true, edit_project: true, create_quote: true } },
      resources: { enabled: true, actions: { view: true, manage_allocations: true } },
      hardware: {
        enabled: true,
        actions: { view: true, allocate: true, checkout: true, checkin: true },
      },
      leave: {
        enabled: true,
        actions: {
          view_own: true,
          request_own: true,
          edit_own: true,
          view_reports: true,
          approve_reports: true,
          view_department: true,
        },
      },
    },
  },
  {
    id: 'perm_user',
    name: 'Standard User',
    access: {
      dashboard: { enabled: true, actions: { view: true } },
      my_data: { enabled: true, actions: { view: true, edit_avatar: true } },
      crm: { enabled: true, actions: { view: true } },
      touchpoints: { enabled: true, actions: { view: true, create: true } },
      projects: { enabled: true, actions: { view: true } },
      resources: { enabled: true, actions: { view: true } },
      hardware: { enabled: true, actions: { view: true, checkout: true, checkin: true } },
      leave: { enabled: true, actions: { view_own: true, request_own: true, edit_own: true } },
    },
  },
  {
    id: 'perm_projects_only',
    name: 'Projects Only',
    access: {
      dashboard: { enabled: true, actions: { view: true } },
      my_data: { enabled: true, actions: { view: true, edit_avatar: true } },
      projects: { enabled: true, actions: { view: true } },
      leave: { enabled: true, actions: { view_own: true, request_own: true, edit_own: true } },
    },
  },
];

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
  { id: 'reg_usa', name: 'North America' },
];

export const OFFICES: Office[] = [
  { id: 'off_lon', name: 'London', regionId: 'reg_uk' },
  { id: 'off_man', name: 'Manchester', regionId: 'reg_uk' },
  { id: 'off_ny', name: 'New York', regionId: 'reg_usa' },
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

// --- STAFF (11 Members) ---
// Note: Allowances are now in hours. e.g. 25 days * 8 hours = 200 hours.
// Each year tracks base, brought forward, sold, and carry over.
export const STAFF: Staff[] = [
  {
    id: 'st_10',
    fullName: 'Ron Swanson',
    email: 'ron@agency.com',
    teamId: 'team_cs',
    officeId: 'off_man',
    jobTitle: 'Project Director',
    workingDays: [1, 2, 3, 4],
    permissionIds: ['perm_admin'],
    leaveAllowances: [
      { year: 2025, base: 240, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 240, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-01-01',
  },
  {
    id: 'st_9',
    fullName: 'Leslie Knope',
    email: 'leslie@agency.com',
    teamId: 'team_cs',
    officeId: 'off_lon',
    jobTitle: 'Account Director',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_10',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-01-01',
  },

  {
    id: 'st_1',
    fullName: 'Sarah Jenkins',
    email: 'sarah@agency.com',
    teamId: 'team_strat',
    officeId: 'off_lon',
    jobTitle: 'Strategy Director',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_9',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-03-01',
  },
  {
    id: 'st_2',
    fullName: 'Mike Ross',
    email: 'mike@agency.com',
    teamId: 'team_create',
    officeId: 'off_man',
    jobTitle: 'Senior Designer',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_9',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-02-15',
  },
  {
    id: 'st_3',
    fullName: 'Jessica Pearson',
    email: 'jessica@agency.com',
    teamId: 'team_create',
    officeId: 'off_lon',
    jobTitle: 'Creative Director',
    workingDays: [1, 2, 3, 4],
    lineManagerId: 'st_10',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 224, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 224, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2023-06-01',
  },
  {
    id: 'st_4',
    fullName: 'Tom Haverford',
    email: 'tom@agency.com',
    teamId: 'team_eng',
    officeId: 'off_ny',
    jobTitle: 'Lead Developer',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_9',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-01-01',
  },
  {
    id: 'st_5',
    fullName: 'Ben Wyatt',
    email: 'ben@agency.com',
    teamId: 'team_eng',
    officeId: 'off_ny',
    jobTitle: 'Frontend Dev',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_4',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-05-01',
  },
  {
    id: 'st_6',
    fullName: 'Andy Dwyer',
    email: 'andy@agency.com',
    teamId: 'team_motion',
    officeId: 'off_lon',
    jobTitle: 'Motion Designer',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_9',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-04-01',
  },
  {
    id: 'st_7',
    fullName: 'April Ludgate',
    email: 'april@agency.com',
    teamId: 'team_social',
    officeId: 'off_man',
    jobTitle: 'Social Manager',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_9',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-01-01',
  },
  {
    id: 'st_8',
    fullName: 'Donna Meagle',
    email: 'donna@agency.com',
    teamId: 'team_social',
    officeId: 'off_ny',
    jobTitle: 'Content Creator',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_9',
    permissionIds: ['perm_user'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-01-01',
  },
  {
    id: 'st_11',
    fullName: 'Jerry Gergich',
    email: 'jerry@agency.com',
    teamId: 'team_eng',
    officeId: 'off_lon',
    jobTitle: 'Project Coordinator',
    workingDays: [1, 2, 3, 4, 5],
    lineManagerId: 'st_9',
    permissionIds: ['perm_projects_only'],
    leaveAllowances: [
      { year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 },
      { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ],
    startDate: '2024-01-01',
  },
];

// --- HARDWARE ---
export const HARDWARE: HardwareItem[] = [
  {
    id: 'hw_1',
    name: 'MacBook Pro 16"',
    serialNumber: 'FVFXL123',
    type: 'Laptop',
    officeId: 'off_lon',
    assignedUserId: 'st_1',
    condition: 'Good',
    purchaseDate: '2024-01-15',
  },
  {
    id: 'hw_2',
    name: 'MacBook Pro 14"',
    serialNumber: 'FVFXL456',
    type: 'Laptop',
    officeId: 'off_man',
    assignedUserId: 'st_2',
    condition: 'New',
    purchaseDate: '2024-02-20',
  },
  {
    id: 'hw_3',
    name: 'Dell UltraSharp 27"',
    serialNumber: 'DL-998877',
    type: 'Monitor',
    officeId: 'off_lon',
    condition: 'Good',
    purchaseDate: '2023-11-10',
  },
  {
    id: 'hw_4',
    name: 'iPad Pro 12.9"',
    serialNumber: 'AP-IPAD-01',
    type: 'Tablet',
    officeId: 'off_ny',
    assignedUserId: 'st_4',
    condition: 'Good',
    purchaseDate: '2024-01-05',
  },
  {
    id: 'hw_5',
    name: 'iPhone 15 Pro (Test Device)',
    serialNumber: 'AP-IPHN-99',
    type: 'Phone',
    officeId: 'off_man',
    condition: 'New',
    purchaseDate: '2024-03-01',
  },
  {
    id: 'hw_6',
    name: 'MacBook Air M2',
    serialNumber: 'FVFXL789',
    type: 'Laptop',
    officeId: 'off_lon',
    condition: 'Fair',
    purchaseDate: '2023-01-15',
  },
  {
    id: 'hw_7',
    name: 'Magic Mouse 2',
    serialNumber: 'MM-001',
    type: 'Accessory',
    officeId: 'off_lon',
    assignedUserId: 'st_1',
    condition: 'Good',
  },
];

// --- STAFF ROLES (Job Role Rates) ---
export const ROLES: StaffRole[] = [
  {
    id: 'rc_1',
    roleName: 'Strategy Director',
    band: 'Director',
    hourlyRate: 200,
    dailyRate: 1600,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_2',
    roleName: 'Creative Director',
    band: 'Director',
    hourlyRate: 180,
    dailyRate: 1440,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_3',
    roleName: 'Senior Designer',
    band: 'Senior',
    hourlyRate: 140,
    dailyRate: 1120,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_4',
    roleName: 'Lead Developer',
    band: 'Senior',
    hourlyRate: 160,
    dailyRate: 1280,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_5',
    roleName: 'Frontend Dev',
    band: 'Mid',
    hourlyRate: 110,
    dailyRate: 880,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_6',
    roleName: 'Motion Designer',
    band: 'Mid',
    hourlyRate: 120,
    dailyRate: 960,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_7',
    roleName: 'Social Manager',
    band: 'Mid',
    hourlyRate: 100,
    dailyRate: 800,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_8',
    roleName: 'Content Creator',
    band: 'Junior',
    hourlyRate: 80,
    dailyRate: 640,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_9',
    roleName: 'Account Director',
    band: 'Senior',
    hourlyRate: 150,
    dailyRate: 1200,
    effectiveDate: '2025-01-01',
  },
  {
    id: 'rc_10',
    roleName: 'Project Director',
    band: 'Director',
    hourlyRate: 170,
    dailyRate: 1360,
    effectiveDate: '2025-01-01',
  },
];

// --- STAFF HISTORY (Costs) ---
export const STAFF_HISTORY: StaffHistory[] = STAFF.map((s) => ({
  id: `hist_${s.id}`,
  staffId: s.id,
  effectiveDate: '2025-01-01',
  hourlyRate: 50, // Simplified internal cost base
  weeklyCapacity: 40,
  targetUtilization: 0.8,
}));

// --- ORGANISATIONS ---
const EXTERNAL_ORGANISATION = {
  relationship: 'external' as const,
  relationshipLevel: 2,
  importanceLevel: 3,
  createdAt: '2026-01-05T09:00:00.000Z',
  updatedAt: '2026-01-05T09:00:00.000Z',
};

export const ORGANISATIONS: Organisation[] = [
  {
    ...EXTERNAL_ORGANISATION,
    id: 'cl_tech',
    name: 'TechCorp Industries',
    sectorId: 'sec_tech',
    contactEmail: 'contact@techcorp.example',
    status: 'Active',
    ownerIds: ['st_9', 'st_1'],
    fields: { market: ['mkt_na'] },
    regionId: 'reg_usa',
    tagIds: [],
  },
  {
    ...EXTERNAL_ORGANISATION,
    id: 'cl_retail',
    name: 'RetailGiant Ltd',
    sectorId: 'sec_retail',
    contactEmail: 'marketing@retailgiant.example',
    status: 'Active',
    ownerIds: ['st_9', 'st_10'],
    fields: { market: ['mkt_uk'] },
    regionId: 'reg_uk',
    tagIds: [],
  },
  {
    ...EXTERNAL_ORGANISATION,
    id: 'cl_fin',
    name: 'FinancePlus Bank',
    sectorId: 'sec_fin',
    contactEmail: 'procurement@finplus.example',
    status: 'Active',
    ownerIds: ['st_10'],
    fields: { market: ['mkt_uk'] },
    regionId: 'reg_uk',
    tagIds: [],
  },
  {
    ...EXTERNAL_ORGANISATION,
    id: 'cl_health',
    name: 'MediCare Systems',
    sectorId: 'sec_health',
    contactEmail: 'info@medicare.example',
    status: 'Active',
    ownerIds: ['st_1'],
    fields: { market: ['mkt_ie'] },
    regionId: 'reg_uk',
    tagIds: ['tag_watch'],
  },
  {
    ...EXTERNAL_ORGANISATION,
    id: 'cl_auto',
    name: 'Velocity Motors',
    sectorId: 'sec_tech',
    contactEmail: 'sales@velocity.example',
    status: 'Prospect',
    ownerIds: ['st_9'],
    fields: { market: ['mkt_na'] },
    regionId: 'reg_usa',
    tagIds: ['tag_enhanced'],
  },
  ...CRM_ORGANISATIONS,
];

// --- PROJECTS ---
// Current Date: 2026-05-05
// 3 Weeks Ago: 2026-04-14
const BASE_PROJECTS: Project[] = [
  // Existing Historical
  {
    id: 'prj_1',
    organisationId: 'cl_tech',
    name: 'Q4 Brand Audit',
    description: 'Comprehensive brand review.',
    status: 'Closed',
    closureType: 'Won',
    startDate: '2025-09-01',
    dueDate: '2025-11-30',
    estimatedBudgetValue: 45000,
    defaultUpliftMultiplier: 1.6,
    color: '#10b981',
  },
  {
    id: 'prj_2',
    organisationId: 'cl_retail',
    name: 'Holiday Campaign 2025',
    description: 'Christmas social & digital push.',
    status: 'Closed',
    closureType: 'Won',
    startDate: '2025-10-15',
    dueDate: '2025-12-20',
    estimatedBudgetValue: 80000,
    defaultUpliftMultiplier: 1.8,
    color: '#f43f5e',
  },

  // Active Projects starting 3 weeks ago
  {
    id: 'prj_new_1',
    organisationId: 'cl_tech',
    name: 'AI Integration Sprint',
    description: 'Implementing LLM wrappers for internal tools.',
    status: 'Active',
    startDate: '2026-04-14',
    dueDate: '2026-06-30',
    estimatedBudgetValue: 65000,
    defaultUpliftMultiplier: 2.0,
    color: '#06b6d4',
  },
  {
    id: 'prj_new_2',
    organisationId: 'cl_retail',
    name: 'Summer Refresh Lookbook',
    description: 'Digital assets for summer collection.',
    status: 'Active',
    startDate: '2026-04-20',
    dueDate: '2026-07-15',
    estimatedBudgetValue: 40000,
    defaultUpliftMultiplier: 1.6,
    color: '#f97316',
  },
  {
    id: 'prj_new_3',
    organisationId: 'cl_health',
    name: 'Patient Portal UI Redesign',
    description: 'Accessibility-first mobile redesign.',
    status: 'Active',
    startDate: '2026-04-14',
    dueDate: '2026-08-01',
    estimatedBudgetValue: 95000,
    defaultUpliftMultiplier: 1.8,
    color: '#8b5cf6',
  },
  {
    id: 'prj_new_4',
    organisationId: 'cl_acme_uk_wfin',
    name: 'Compliance Dashboard',
    description: 'Internal tracking for new regulations.',
    status: 'Active',
    startDate: '2026-04-25',
    dueDate: '2026-07-20',
    estimatedBudgetValue: 120000,
    defaultUpliftMultiplier: 2.0,
    color: '#ef4444',
  },

  // Quoting
  {
    id: 'prj_6',
    organisationId: 'cl_fin',
    name: '2026 Strategy Roadmap',
    description: 'Annual strategic planning.',
    status: 'Quoting',
    startDate: '2026-05-15',
    dueDate: '2026-06-30',
    estimatedBudgetValue: 25000,
    defaultUpliftMultiplier: 2.0,
    color: '#f59e0b',
  },
  {
    id: 'prj_lead_1',
    organisationId: 'cl_auto',
    name: 'Electric Launch Assets',
    description: 'CGI and social campaign.',
    status: 'Lead',
    startDate: '2026-06-01',
    dueDate: '2026-08-30',
    estimatedBudgetValue: 150000,
    defaultUpliftMultiplier: 1.8,
    color: '#334155',
  },
];

// --- ALLOCATIONS ---
// Covering 3 weeks ago to 2 months from now (~2026-07-05)
export const ALLOCATIONS: Allocation[] = [
  // AI Integration (Apr 14 - Jun 30)
  {
    id: 'al_new_1',
    projectId: 'prj_new_1',
    staffId: 'st_4',
    hours: 160,
    startDate: '2026-04-14',
    endDate: '2026-06-30',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Tom
  {
    id: 'al_new_2',
    projectId: 'prj_new_1',
    staffId: 'st_5',
    hours: 160,
    startDate: '2026-04-14',
    endDate: '2026-06-30',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Ben

  // Summer Refresh (Apr 20 - Jul 15)
  {
    id: 'al_new_3',
    projectId: 'prj_new_2',
    staffId: 'st_2',
    hours: 120,
    startDate: '2026-04-20',
    endDate: '2026-07-15',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Mike
  {
    id: 'al_new_4',
    projectId: 'prj_new_2',
    staffId: 'st_6',
    hours: 80,
    startDate: '2026-05-01',
    endDate: '2026-07-05',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Andy
  {
    id: 'al_new_5',
    projectId: 'prj_new_2',
    staffId: 'st_8',
    hours: 100,
    startDate: '2026-04-20',
    endDate: '2026-07-15',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Donna

  // Patient Portal (Apr 14 - Aug 1)
  {
    id: 'al_new_6',
    projectId: 'prj_new_3',
    staffId: 'st_3',
    hours: 200,
    startDate: '2026-04-14',
    endDate: '2026-07-05',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Jessica
  {
    id: 'al_new_7',
    projectId: 'prj_new_3',
    staffId: 'st_1',
    hours: 40,
    startDate: '2026-05-01',
    endDate: '2026-06-01',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Sarah
  {
    id: 'al_new_8',
    projectId: 'prj_new_3',
    staffId: 'st_9',
    hours: 30,
    startDate: '2026-04-14',
    endDate: '2026-07-30',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Leslie

  // Compliance (Apr 25 - Jul 20)
  {
    id: 'al_new_9',
    projectId: 'prj_new_4',
    staffId: 'st_4',
    hours: 80,
    startDate: '2026-05-15',
    endDate: '2026-07-05',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // Tom (Shared)
  {
    id: 'al_new_10',
    projectId: 'prj_new_4',
    staffId: 'st_7',
    hours: 140,
    startDate: '2026-04-25',
    endDate: '2026-07-20',
    status: 'Confirmed',
    billableType: 'Productive',
  }, // April
  {
    id: 'al_new_11',
    projectId: 'prj_new_4',
    staffId: 'st_10',
    hours: 40,
    startDate: '2026-04-25',
    endDate: '2026-07-20',
    status: 'Confirmed',
    billableType: 'Investment',
  }, // Ron (Oversight)

  // Internal/Admin Bookings
  {
    id: 'al_int_1',
    projectId: '',
    staffId: 'st_10',
    hours: 80,
    startDate: '2026-05-01',
    endDate: '2026-07-31',
    status: 'Confirmed',
    billableType: 'Investment',
    notes: 'Mgmt Admin',
  },
];

export const PROJECTS: Project[] = [
  ...BASE_PROJECTS.map((p) => ({ ...p, ...PROJECT_RELATIONSHIPS[p.id] })),
  ...PIPELINE_PROJECTS,
];

// --- CRM (organisation tree, people, touchpoints, config) ---
export { ACTIONS, CONFIG_LISTS, CUSTOM_FIELDS, TOUCHPOINTS, PEOPLE } from './crmSeed';

// --- QUOTES ---
export const QUOTES: Quote[] = [
  {
    id: 'qt_new_1',
    quoteGroupId: 'qg_new_1',
    projectId: 'prj_new_1',
    version: 1,
    description: 'AI Sprint V1',
    status: 'Approved',
    dateCreated: '2026-04-10',
    items: [
      {
        id: 'qi_3',
        roleId: 'rc_4',
        roleName: 'Lead Developer',
        band: 'Senior',
        hours: 200,
        rate: 160,
        total: 32000,
        sectionId: 's_dev',
      },
      {
        id: 'qi_4',
        roleId: 'rc_5',
        roleName: 'Frontend Dev',
        band: 'Mid',
        hours: 150,
        rate: 110,
        total: 16500,
        sectionId: 's_dev',
      },
    ],
    sections: [{ id: 's_dev', name: 'Platform Development' }],
    percentageItems: [],
    expenses: [],
    config: { upliftMultiplier: 2.0, contingencyPercent: 5, quoteDate: '2026-04-10' },
  },
  {
    id: 'qt_new_2',
    quoteGroupId: 'qg_new_2',
    projectId: 'prj_new_2',
    version: 1,
    description: 'Summer Refresh Initial Quote',
    status: 'Approved',
    dateCreated: '2026-04-15',
    items: [
      {
        id: 'qi_5',
        roleId: 'rc_3',
        roleName: 'Senior Designer',
        band: 'Senior',
        hours: 120,
        rate: 140,
        total: 16800,
        sectionId: 's_exec',
      },
    ],
    sections: [{ id: 's_exec', name: 'Execution' }],
    percentageItems: [],
    expenses: [],
    config: { upliftMultiplier: 1.6, contingencyPercent: 5, quoteDate: '2026-04-15' },
  },
  {
    id: 'qt_new_3',
    quoteGroupId: 'qg_new_3',
    projectId: 'prj_new_3',
    version: 1,
    description: 'Portal Redesign V1',
    status: 'Approved',
    dateCreated: '2026-04-12',
    items: [
      {
        id: 'qi_6',
        roleId: 'rc_2',
        roleName: 'Creative Director',
        band: 'Director',
        hours: 40,
        rate: 180,
        total: 7200,
        sectionId: 's_creative',
      },
      {
        id: 'qi_7',
        roleId: 'rc_3',
        roleName: 'Senior Designer',
        band: 'Senior',
        hours: 160,
        rate: 140,
        total: 22400,
        sectionId: 's_creative',
      },
    ],
    sections: [{ id: 's_creative', name: 'Creative Phase' }],
    percentageItems: [],
    expenses: [],
    config: { upliftMultiplier: 1.8, contingencyPercent: 5, quoteDate: '2026-04-12' },
  },
  {
    id: 'qt_new_4',
    quoteGroupId: 'qg_new_4',
    projectId: 'prj_new_4',
    version: 1,
    description: 'Compliance Tool Quote',
    status: 'Approved',
    dateCreated: '2026-04-20',
    items: [
      {
        id: 'qi_8',
        roleId: 'rc_4',
        roleName: 'Lead Developer',
        band: 'Senior',
        hours: 300,
        rate: 160,
        total: 48000,
        sectionId: 's_build',
      },
    ],
    sections: [{ id: 's_build', name: 'Software Build' }],
    percentageItems: [],
    expenses: [],
    config: { upliftMultiplier: 2.0, contingencyPercent: 5, quoteDate: '2026-04-20' },
  },
];

// --- LEAVE ---
export const LEAVE_REQUESTS: LeaveRequest[] = [
  {
    id: 'lv_new_1',
    staffId: 'st_1',
    startDate: '2026-06-15',
    endDate: '2026-06-25',
    totalHours: 80,
    leaveType: 'Annual',
    status: 'Approved',
  },
  {
    id: 'lv_new_2',
    staffId: 'st_5',
    startDate: '2026-07-06',
    endDate: '2026-07-10',
    totalHours: 40,
    leaveType: 'Annual',
    status: 'Pending',
  },
  {
    id: 'lv_curr_1',
    staffId: 'st_2',
    startDate: '2026-05-15',
    endDate: '2026-05-18',
    totalHours: 16,
    leaveType: 'Unpaid',
    status: 'Approved',
  },
];

// --- EXPENSES ---
export const PROJECT_EXPENSES: ProjectExpense[] = [
  {
    id: 'pexp_1',
    projectId: 'prj_new_1',
    description: 'API Subscription (OpenAI)',
    amount: 250,
    date: '2026-04-20',
    category: 'Software',
  },
  {
    id: 'pexp_2',
    projectId: 'prj_new_1',
    description: 'Cloud Credits',
    amount: 500,
    date: '2026-05-01',
    category: 'Software',
  },
  {
    id: 'pexp_3',
    projectId: 'prj_new_3',
    description: 'Accessibility Testing Kit',
    amount: 1200,
    date: '2026-04-25',
    category: 'Equipment',
  },
];

export const TIMESHEETS: Timesheet[] = []; // Empty for now

export const QUOTE_TEMPLATES: QuoteTemplate[] = [
  {
    id: 'tpl_standard',
    name: 'Standard Project',
    description: 'Basic setup with Strategy, Design, and Dev.',
    sections: [
      { id: 's1', name: 'Discovery' },
      { id: 's2', name: 'Execution' },
    ],
    items: [
      {
        id: 'ti_1',
        roleId: 'rc_1',
        roleName: 'Strategy Director',
        band: 'Director',
        hours: 10,
        rate: 200,
        total: 2000,
        sectionId: 's1',
      },
      {
        id: 'ti_2',
        roleId: 'rc_3',
        roleName: 'Senior Designer',
        band: 'Senior',
        hours: 20,
        rate: 140,
        total: 2800,
        sectionId: 's2',
      },
    ],
    percentageItems: [],
    expenses: [],
    defaultContingencyPercent: 5,
  },
];
