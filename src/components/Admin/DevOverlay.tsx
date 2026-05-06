import React, { useState } from 'react';
import { Bot, RefreshCcw, Trash2 } from 'lucide-react';
import { dataService } from '../../services/dataService';

export const DevOverlay: React.FC = () => {
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);

  const performReset = async () => {
    if (!confirming) {
        setConfirming(true);
        return;
    }
    setLoading(true);
    try {
        await dataService.wipeDatabase();
        // Updated seed template with richer data and requested timelines
        const templateData = {
          SECTORS: [
              { id: 'sec_tech', name: 'Technology' },
              { id: 'sec_retail', name: 'Retail' },
              { id: 'sec_fin', name: 'Finance' },
              { id: 'sec_health', name: 'Healthcare' }
          ],
          REGIONS: [{ id: 'reg_uk', name: 'UK & Europe' }, { id: 'reg_usa', name: 'North America' }],
          OFFICES: [
              { id: 'off_lon', name: 'London', regionId: 'reg_uk' },
              { id: 'off_man', name: 'Manchester', regionId: 'reg_uk' },
              { id: 'off_ny', name: 'New York', regionId: 'reg_usa' }
          ],
          TEAMS: [
              { id: 'team_strat', name: 'Strategy' },
              { id: 'team_create', name: 'Creative & Design' },
              { id: 'team_eng', name: 'Engineering' },
              { id: 'team_motion', name: 'Motion' },
              { id: 'team_social', name: 'Social Media' },
              { id: 'team_cs', name: 'Client Services' }
          ],
          PERMISSIONS: [
              { id: 'perm_admin', name: 'Administrator', permissions: ['dashboard', 'crm', 'manage_crm', 'engagements', 'manage_engagements', 'projects', 'manage_projects', 'resources', 'manage_resources', 'view_hardware', 'checkout_hardware', 'manage_hardware', 'leave', 'approve_leave', 'admin', 'view_financials'] },
              { id: 'perm_user', name: 'Standard User', permissions: ['dashboard', 'crm', 'engagements', 'projects', 'resources', 'view_hardware', 'checkout_hardware', 'leave'] }
          ],
          ROLES: [
              { id: 'rc_1', roleName: 'Strategy Director', band: 'Director', hourlyRate: 200, dailyRate: 1600, effectiveDate: '2025-01-01' },
              { id: 'rc_2', roleName: 'Creative Director', band: 'Director', hourlyRate: 180, dailyRate: 1440, effectiveDate: '2025-01-01' },
              { id: 'rc_3', roleName: 'Senior Designer', band: 'Senior', hourlyRate: 140, dailyRate: 1120, effectiveDate: '2025-01-01' },
              { id: 'rc_4', roleName: 'Lead Developer', band: 'Senior', hourlyRate: 160, dailyRate: 1280, effectiveDate: '2025-01-01' },
              { id: 'rc_5', roleName: 'Frontend Dev', band: 'Mid', hourlyRate: 110, dailyRate: 880, effectiveDate: '2025-01-01' },
              { id: 'rc_9', roleName: 'Account Director', band: 'Senior', hourlyRate: 150, dailyRate: 1200, effectiveDate: '2025-01-01' },
              { id: 'rc_10', roleName: 'Project Director', band: 'Director', hourlyRate: 170, dailyRate: 1360, effectiveDate: '2025-01-01' }
          ],
          STAFF: [
              { id: 'st_10', fullName: 'Ron Swanson', email: 'ron@agency.com', teamId: 'team_cs', officeId: 'off_man', jobTitle: 'Project Director', workingDays: [1, 2, 3, 4], permissionId: 'perm_admin', allowances: [{ year: 2025, base: 240, brought: 0, sold: 0, carryOver: 0 }, { year: 2026, base: 240, brought: 0, sold: 0, carryOver: 0 }], startDate: '2024-01-01' },
              { id: 'st_9', fullName: 'Leslie Knope', email: 'leslie@agency.com', teamId: 'team_cs', officeId: 'off_lon', jobTitle: 'Account Director', workingDays: [1, 2, 3, 4, 5], lineManagerId: 'st_10', permissionId: 'perm_user', allowances: [{ year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 }, { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 }], startDate: '2024-01-01' },
              { id: 'st_1', fullName: 'Sarah Jenkins', email: 'sarah@agency.com', teamId: 'team_strat', officeId: 'off_lon', jobTitle: 'Strategy Director', workingDays: [1, 2, 3, 4, 5], permissionId: 'perm_user', allowances: [{ year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 }, { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 }], startDate: '2024-03-01' },
              { id: 'st_2', fullName: 'Mike Ross', email: 'mike@agency.com', teamId: 'team_create', officeId: 'off_man', jobTitle: 'Senior Designer', workingDays: [1, 2, 3, 4, 5], permissionId: 'perm_user', allowances: [{ year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 }, { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 }], startDate: '2024-02-15' },
              { id: 'st_3', fullName: 'Jessica Pearson', email: 'jessica@agency.com', teamId: 'team_create', officeId: 'off_lon', jobTitle: 'Creative Director', workingDays: [1, 2, 3, 4], permissionId: 'perm_user', allowances: [{ year: 2025, base: 224, brought: 0, sold: 0, carryOver: 0 }, { year: 2026, base: 224, brought: 0, sold: 0, carryOver: 0 }], startDate: '2023-06-01' },
              { id: 'st_4', fullName: 'Tom Haverford', email: 'tom@agency.com', teamId: 'team_eng', officeId: 'off_ny', jobTitle: 'Lead Developer', workingDays: [1, 2, 3, 4, 5], permissionId: 'perm_user', allowances: [{ year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 }, { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 }], startDate: '2024-01-01' },
              { id: 'st_5', fullName: 'Ben Wyatt', email: 'ben@agency.com', teamId: 'team_eng', officeId: 'off_ny', jobTitle: 'Frontend Dev', workingDays: [1, 2, 3, 4, 5], permissionId: 'perm_user', allowances: [{ year: 2025, base: 200, brought: 0, sold: 0, carryOver: 0 }, { year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 }], startDate: '2024-05-01' },
              // Special system admin user
              { id: 'st_dev', fullName: 'Thomas Greener', email: 'thomas.greener1991@gmail.com', teamId: 'team_cs', officeId: 'off_lon', jobTitle: 'System Administrator', workingDays: [1, 2, 3, 4, 5], permissionId: 'perm_admin', allowances: [{ year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 }], startDate: '2026-01-01' }
          ],
          CLIENTS: [
              { id: 'cl_tech', name: 'TechCorp Industries', type: 'Company', sectorId: 'sec_tech', status: 'Active', ownerIds: ['st_9'], contacts: [{ id: 'cc_1', name: 'Elon M.', role: 'CEO', email: 'e@techcorp.com', isPrimary: true }] },
              { id: 'cl_retail', name: 'RetailGiant Ltd', type: 'Company', sectorId: 'sec_retail', status: 'Active', ownerIds: ['st_9'], contacts: [] },
              { id: 'cl_health', name: 'MediCare Systems', type: 'Company', sectorId: 'sec_health', status: 'Active', ownerIds: ['st_1'], contacts: [] }
          ],
          ENGAGEMENTS: [
              { id: 'eng_1', clientId: 'cl_tech', date: '2026-04-14T10:00:00Z', type: 'Meeting', subject: 'LLM Strategy', notes: 'Initial discussions.', internalAttendeeIds: ['st_4'], externalAttendeeNames: ['Elon M.'] }
          ],
          PROJECTS: [
              { id: 'prj_new_1', clientId: 'cl_tech', name: 'AI Integration Sprint', description: 'Implementing LLM wrappers.', status: 'Active', startDate: '2026-04-14', dueDate: '2026-06-30', totalBudgetValue: 65000, defaultUpliftMultiplier: 2.0, color: '#06b6d4' },
              { id: 'prj_new_3', clientId: 'cl_health', name: 'Patient Portal UI Redesign', description: 'Accessibility overhaul.', status: 'Active', startDate: '2026-04-14', dueDate: '2026-08-01', totalBudgetValue: 95000, defaultUpliftMultiplier: 1.8, color: '#8b5cf6' },
              { id: 'prj_new_4', clientId: 'cl_fin', name: 'Compliance Dashboard', description: 'Internal tracking.', status: 'Active', startDate: '2026-04-25', dueDate: '2026-07-20', totalBudgetValue: 120000, defaultUpliftMultiplier: 2.0, color: '#ef4444' }
          ],
          ALLOCATIONS: [
              { id: 'al_new_1', projectId: 'prj_new_1', staffId: 'st_4', hours: 160, startDate: '2026-04-14', endDate: '2026-06-30', status: 'Confirmed', billableType: 'Productive' },
              { id: 'al_new_2', projectId: 'prj_new_1', staffId: 'st_5', hours: 160, startDate: '2026-04-14', endDate: '2026-06-30', status: 'Confirmed', billableType: 'Productive' },
              { id: 'al_new_6', projectId: 'prj_new_3', staffId: 'st_3', hours: 200, startDate: '2026-04-14', endDate: '2026-07-05', status: 'Confirmed', billableType: 'Productive' }
          ],
          HARDWARE: [{ id: 'hw_1', name: 'Work Laptop', serialNumber: 'SN12345', type: 'Laptop', officeId: 'off_lon', condition: 'New' }],
          QUOTES: [
              { id: 'qt_new_1', projectId: 'prj_new_1', status: 'Approved', dateCreated: '2026-04-10', totalAmount: 101850 },
              { id: 'qt_new_2', projectId: 'prj_new_3', status: 'Approved', dateCreated: '2026-04-12', totalAmount: 55944 },
              { id: 'qt_new_3', projectId: 'prj_new_4', status: 'Approved', dateCreated: '2026-04-20', totalAmount: 100800 }
          ],
          LEAVE_REQUESTS: [
            { id: 'lv_new_1', staffId: 'st_1', startDate: '2026-06-15', endDate: '2026-06-25', totalHours: 80, leaveType: 'Annual', status: 'Approved' }
          ],
          QUOTE_TEMPLATES: [
            {
              id: 'tpl_standard',
              name: 'Standard Project',
              description: 'Basic setup with Strategy and Dev.',
              sections: [{ id: 's1', name: 'Phase 1' }],
              items: [{ id: 'ti_1', roleId: 'rc_1', roleName: 'Strategy Director', band: 'Director', hours: 10, rate: 200, total: 2000, sectionId: 's1' }],
              percentageItems: [],
              expenses: [],
              defaultContingencyPercent: 5
            }
          ],
          PROJECT_EXPENSES: [
              { id: 'pexp_1', projectId: 'prj_new_1', description: 'API Subscription (OpenAI)', amount: 250, date: '2026-04-20', category: 'Software' },
              { id: 'pexp_2', projectId: 'prj_new_1', description: 'Cloud Credits', amount: 500, date: '2026-05-01', category: 'Software' },
              { id: 'pexp_3', projectId: 'prj_new_3', description: 'Accessibility Testing Kit', amount: 1200, date: '2026-04-25', category: 'Equipment' }
          ],
          TIMESHEETS: [],
          STAFF_HISTORY_MAP: {
              'st_10': [{ id: 'h_10', effectiveDate: '2025-01-01', hourlyRate: 80, weeklyCapacity: 40, targetUtilization: 0.8 }],
              'st_9': [{ id: 'h_9', effectiveDate: '2025-01-01', hourlyRate: 70, weeklyCapacity: 40, targetUtilization: 0.8 }],
              'st_4': [{ id: 'h_4', effectiveDate: '2025-01-01', hourlyRate: 60, weeklyCapacity: 40, targetUtilization: 0.8 }],
              'st_dev': [{ id: 'h_dev', effectiveDate: '2026-01-01', hourlyRate: 100, weeklyCapacity: 40, targetUtilization: 0.8 }]
          }
        };
        await dataService.seedDatabase(templateData);
        alert("Database reset successfully!");
        window.location.reload();
    } catch (e: any) {
        alert("Reset failed: " + e.message);
        setConfirming(false);
    } finally {
        setLoading(false);
    }
  };

  return (
    <button
      onClick={performReset}
      disabled={loading}
      className={`fixed bottom-4 right-4 z-[9999] ${confirming ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-600 hover:bg-rose-700'} text-white font-bold py-3 px-6 rounded-full shadow-2xl flex items-center gap-2 transition-colors`}
    >
      <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
      {loading ? 'Resetting...' : (confirming ? 'Click to Confirm Wipe & Re-seed' : 'Hard Reset DB')}
    </button>
  );
};
