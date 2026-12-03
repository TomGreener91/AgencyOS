import { ApiRequestError, apiGet, apiSend } from '@/services/api.service';
import * as admin from '@/services/api/admin.api';
import * as deliveryApi from '@/services/api/delivery.api';
import * as hardwareApi from '@/services/api/hardware.api';
import * as leaveApi from '@/services/api/leave.api';
import * as projectsApi from '@/services/api/projects.api';
import * as quotesApi from '@/services/api/quotes.api';
import * as staffApi from '@/services/api/staff.api';
import { getSession } from '@/services/api/me.api';
import { FirebaseDataProvider } from '@/services/firebase.service';
import type { Session, StaffFinancialConfig, StaffLeaveAllowanceRecord } from '@/services/types';
import type { CrmWriteSet } from '@/utils/crmWrites';
import { getStaffHistoryForDate } from '@/utils/capacity';
import { rolesInForceOn } from '@/utils/roles';
import type {
  ConfigItem,
  ConfigListKey,
  CustomFieldDefinition,
  HardwareItem,
  LeaveRequest,
  Allocation,
  Organisation,
  Person,
  Office,
  Permission,
  LeaveAllowance,
  Project,
  ProjectExpense,
  ProjectStatus,
  Quote,
  QuoteTemplate,
  Region,
  Sector,
  Staff,
  StaffHistory,
  StaffRole,
  Team,
  Timesheet,
} from '@/types';

const NOT_FOUND = 404;

const address = (collection: string, id: string): string =>
  `/crm/${collection}/${encodeURIComponent(id)}`;

const listPath = (key: ConfigListKey): string =>
  `/settings/config-lists/${encodeURIComponent(key)}`;

/**
 * The app's data provider while modules move to Postgres: CRM reads go through the API, and every
 * method not yet moved still uses Firestore through the base class.
 */
export class ApiDataProvider extends FirebaseDataProvider {
  /** Loads the signed-in staff member, every permission set and their leave allowances in one API call. */
  async getSession(): Promise<Session> {
    return getSession();
  }

  /** Lists every organisation, with its last touched date, from the API. */
  override async getOrganisations(): Promise<Organisation[]> {
    return (await apiGet<{ organisations: Organisation[] }>('/crm/organisations')).organisations;
  }

  /** Reads one organisation from the API; undefined when it doesn't exist. */
  override async getOrganisationById(id: string): Promise<Organisation | undefined> {
    try {
      const path = `/crm/organisations/${encodeURIComponent(id)}`;
      return (await apiGet<{ organisation: Organisation }>(path)).organisation;
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === NOT_FOUND) return undefined;
      throw err;
    }
  }

  /** Lists people from the API: everyone, or only `ids` so a page can re-read the people a save affected. */
  override async getPeople(ids?: readonly string[]): Promise<Person[]> {
    if (ids?.length === 0) return [];
    return (await apiGet<{ people: Person[] }>('/crm/people', { ids: ids?.join(',') })).people;
  }

  /** Lists projects with `influenced` and `approvedRevenue` computed in Postgres; the Projects module keeps `getProjects`. */
  override async getCrmProjects(ids?: readonly string[]): Promise<Project[]> {
    if (ids?.length === 0) return [];
    const query = { ids: ids?.join(',') };
    return (await apiGet<{ projects: Project[] }>('/crm/projects', query)).projects;
  }

  /** Lists every project from the API, with `influenced` and `approvedRevenue`. */
  override async getProjects(): Promise<Project[]> {
    return projectsApi.getProjects();
  }

  /** Lists one organisation's projects from the API. */
  override async getProjectsByOrganisation(organisationId: string): Promise<Project[]> {
    return projectsApi.getProjectsByOrganisation(organisationId);
  }

  /** Reads one project from the API; undefined when it doesn't exist. */
  override async getProjectById(id: string): Promise<Project | undefined> {
    return projectsApi.getProjectById(id);
  }

  /** Creates a project through the API and returns the stored record. */
  override async addProject(project: Project): Promise<Project> {
    return projectsApi.addProject(project);
  }

  /** Saves a project's delivery fields through the API and returns the stored record. */
  override async updateProject(project: Project): Promise<Project> {
    return projectsApi.saveProject(project);
  }

  /** Moves a project to a new status through the API and returns the stored record. */
  override async updateProjectStatus(
    id: string,
    status: ProjectStatus,
  ): Promise<Project | undefined> {
    return projectsApi.saveProjectStatus(id, status);
  }

  /** Saves a project's briefing or closeout notes through the API. */
  override async updateProjectNotes(
    projectId: string,
    kind: 'briefing' | 'closeout',
    notes: string,
  ): Promise<void> {
    return projectsApi.saveProjectNotes(projectId, kind, notes);
  }

  /** Lists a project's actual expenses from the API. */
  override async getProjectExpenses(projectId: string): Promise<ProjectExpense[]> {
    return projectsApi.getProjectExpenses(projectId);
  }

  /** Logs an expense against its project through the API. */
  override async addProjectExpense(expense: ProjectExpense): Promise<ProjectExpense> {
    return projectsApi.addProjectExpense(expense);
  }

  /** Removes an expense from a project through the API. */
  override async deleteProjectExpense(projectId: string, id: string): Promise<void> {
    return projectsApi.deleteProjectExpense(projectId, id);
  }

  /** Lists quote versions of one project, or of all projects, from the API. */
  override async getQuotesByProject(projectId: string): Promise<Quote[]> {
    return quotesApi.getQuotesByProject(projectId);
  }

  /** Reads one quote version from the API; undefined when it doesn't exist. */
  override async getQuoteById(id: string): Promise<Quote | undefined> {
    return quotesApi.getQuoteById(id);
  }

  /** Saves a quote version through the API, creating its group when new. */
  override async addQuote(quote: Quote): Promise<Quote> {
    return quotesApi.addQuote(quote);
  }

  /** Saves an existing quote version through the API. */
  override async updateQuote(quote: Quote): Promise<Quote> {
    return quotesApi.updateQuote(quote);
  }

  /** Approves a quote and activates its project through the API, in one transaction. */
  override async approveQuoteAndActivateProject(quote: Quote, _project: Project): Promise<void> {
    return quotesApi.approveQuote(quote);
  }

  /** Lists the reusable quote templates from the API. */
  override async getQuoteTemplates(): Promise<QuoteTemplate[]> {
    return quotesApi.getQuoteTemplates();
  }

  /** Lists all resource allocations from the API. */
  override async getAllocations(): Promise<Allocation[]> {
    return deliveryApi.getAllocations();
  }

  /** Lists one project's allocations from the API. */
  override async getAllocationsByProject(projectId: string): Promise<Allocation[]> {
    return deliveryApi.getAllocationsByProject(projectId);
  }

  /** Lists one staff member's allocations from the API. */
  override async getAllocationsByStaff(staffId: string): Promise<Allocation[]> {
    return deliveryApi.getAllocationsByStaff(staffId);
  }

  /** Saves a new allocation through the API. */
  override async addAllocation(alloc: Allocation): Promise<Allocation> {
    return deliveryApi.addAllocation(alloc);
  }

  /** Saves changes to an allocation through the API. */
  override async updateAllocation(alloc: Allocation): Promise<Allocation> {
    return deliveryApi.updateAllocation(alloc);
  }

  /** Deletes an allocation through the API. */
  override async deleteAllocation(id: string): Promise<void> {
    return deliveryApi.deleteAllocation(id);
  }

  /** Lists all timesheet entries from the API. */
  override async getTimesheets(): Promise<Timesheet[]> {
    return deliveryApi.getTimesheets();
  }

  /**
   * Computes productive allocated hours and uplifted internal cost for a project using batched staff history lookups.
   */
  override async calculateProjectBurnRate(
    projectId: string,
  ): Promise<{ totalHours: number; totalCost: number }> {
    const project = await this.getProjectById(projectId);
    if (!project) return { totalHours: 0, totalCost: 0 };
    const uplift = project.defaultUpliftMultiplier ?? 1.6;

    const allAllocations = await this.getAllocationsByProject(projectId);
    const productiveAllocations = allAllocations.filter((a) => a.billableType === 'Productive');
    if (productiveAllocations.length === 0) return { totalHours: 0, totalCost: 0 };

    const uniqueStaffIds = Array.from(new Set(productiveAllocations.map((a) => a.staffId)));
    const staffHistories = await Promise.all(uniqueStaffIds.map((id) => this.getStaffHistory(id)));
    const combinedHistory = staffHistories.flat();

    let totalCost = 0;
    let totalHours = 0;

    for (const alloc of productiveAllocations) {
      const config = getStaffHistoryForDate(alloc.staffId, alloc.startDate, combinedHistory);
      const internalHourlyRate = config?.hourlyRate ?? 0;
      totalCost += alloc.hours * (internalHourlyRate * uplift);
      totalHours += alloc.hours;
    }

    return { totalHours, totalCost };
  }

  /** Lists every team from the API. */
  override async getTeams(): Promise<Team[]> {
    return admin.getTeams();
  }

  /** Creates a team through the API. */
  override async addTeam(team: Team): Promise<Team> {
    return admin.saveTeam(team);
  }

  /** Updates a team through the API. */
  override async updateTeam(team: Team): Promise<Team> {
    return admin.saveTeam(team);
  }

  /** Archives a team through the API. */
  override async deleteTeam(id: string): Promise<void> {
    return admin.archiveTeam(id);
  }

  /** Lists every region from the API. */
  override async getRegions(): Promise<Region[]> {
    return admin.getRegions();
  }

  /** Creates a region through the API. */
  override async addRegion(region: Region): Promise<Region> {
    return admin.saveRegion(region);
  }

  /** Updates a region through the API. */
  override async updateRegion(region: Region): Promise<Region> {
    return admin.saveRegion(region);
  }

  /** Archives a region through the API. */
  override async deleteRegion(id: string): Promise<void> {
    return admin.archiveRegion(id);
  }

  /** Lists every office from the API. */
  override async getOffices(): Promise<Office[]> {
    return admin.getOffices();
  }

  /** Creates a office through the API. */
  override async addOffice(office: Office): Promise<Office> {
    return admin.saveOffice(office);
  }

  /** Updates a office through the API. */
  override async updateOffice(office: Office): Promise<Office> {
    return admin.saveOffice(office);
  }

  /** Archives a office through the API. */
  override async deleteOffice(id: string): Promise<void> {
    return admin.archiveOffice(id);
  }

  /** Lists every sector from the API. */
  override async getSectors(): Promise<Sector[]> {
    return admin.getSectors();
  }

  /** Creates a sector through the API. */
  override async addSector(sector: Sector): Promise<Sector> {
    return admin.saveSector(sector);
  }

  /** Updates a sector through the API. */
  override async updateSector(sector: Sector): Promise<Sector> {
    return admin.saveSector(sector);
  }

  /** Archives a sector through the API. */
  override async deleteSector(id: string): Promise<void> {
    return admin.archiveSector(id);
  }

  /** Lists role rate cards from the API; pass 'all' for every one or a date for those in force on it. */
  override async getRoles(date: string): Promise<StaffRole[]> {
    const roles = await admin.getAllRoles();
    return !date || date === 'all' ? roles : rolesInForceOn(roles, date);
  }

  /** Creates a role rate card through the API. */
  override async addRole(item: StaffRole): Promise<StaffRole> {
    return admin.saveRole(item);
  }

  /** Updates a role rate card through the API. */
  override async updateRole(item: StaffRole): Promise<StaffRole> {
    return admin.saveRole(item);
  }

  /** Archives a role rate card through the API. */
  override async deleteRole(id: string): Promise<void> {
    return admin.archiveRole(id);
  }

  /** Lists every permission set from the API. */
  override async getPermissions(): Promise<Permission[]> {
    return admin.getPermissionSets();
  }

  /** Creates a permission set through the API. */
  override async addPermission(permission: Permission): Promise<Permission> {
    return admin.savePermissionSet(permission);
  }

  /** Updates a permission set through the API. */
  override async updatePermission(permission: Permission): Promise<Permission> {
    return admin.savePermissionSet(permission);
  }

  /** Archives a permission set through the API. */
  override async deletePermission(id: string): Promise<void> {
    return admin.archivePermissionSet(id);
  }

  /** Lists every staff member from the API. */
  override async getStaff(): Promise<Staff[]> {
    return staffApi.getStaff();
  }

  /** Lists rate rows for one staff member, or for everyone with 'all', from the API. */
  override async getStaffHistory(staffId: string): Promise<StaffHistory[]> {
    return staffApi.getStaffHistory(staffId);
  }

  /** Lists leave allowances for one staff member, or for everyone, from the API. */
  override async getStaffAllowances(staffId?: string): Promise<StaffLeaveAllowanceRecord[]> {
    return staffApi.getStaffAllowances(staffId);
  }

  /** Saves one year of a staff member's leave allowance through the API. */
  override async updateStaffAllowance(staffId: string, allowance: LeaveAllowance): Promise<void> {
    return staffApi.saveStaffAllowance(staffId, allowance);
  }

  /** Creates a staff member through the API, with a starting rate row. */
  override async addStaff(
    staff: Staff,
    config: StaffFinancialConfig,
    effectiveDate: string,
  ): Promise<Staff> {
    return staffApi.createStaff(staff, config, effectiveDate);
  }

  /** Updates a staff member through the API, recording a rate change from the given date. */
  override async updateStaff(
    staff: Staff,
    config: StaffFinancialConfig,
    effectiveDate: string,
  ): Promise<Staff> {
    return staffApi.saveStaff(staff, config, effectiveDate);
  }

  /** Sets a staff member's photo address through the API. */
  override async updateStaffAvatar(staffId: string, avatarUrl: string): Promise<void> {
    return staffApi.saveStaffAvatar(staffId, avatarUrl);
  }

  /** Moves a staff member to a team through the API, without touching the rest of their record. */
  override async updateStaffTeam(staffId: string, teamId: string): Promise<void> {
    return staffApi.saveStaffTeam(staffId, teamId);
  }

  /** Archives a staff member through the API. */
  override async deleteStaff(id: string): Promise<void> {
    return staffApi.archiveStaff(id);
  }

  /** Uploads a photo to Firebase Storage, then saves its address on the staff member through the API. */
  override async uploadProfilePicture(staffId: string, file: File): Promise<string> {
    const downloadUrl = await staffApi.uploadAvatarFile(staffId, file);
    await staffApi.saveStaffAvatar(staffId, downloadUrl);
    return downloadUrl;
  }

  /** Lists every staff member's leave requests from the API. */
  override async getLeaveRequests(): Promise<LeaveRequest[]> {
    return leaveApi.getLeaveRequests();
  }

  /** Lists one staff member's leave requests from the API. */
  override async getLeaveRequestsByStaff(staffId: string): Promise<LeaveRequest[]> {
    return leaveApi.getLeaveRequests(staffId);
  }

  /** Creates a leave request through the API. */
  override async addLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    return leaveApi.addLeaveRequest(req);
  }

  /** Saves a leave request through the API. */
  override async updateLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    return leaveApi.saveLeaveRequest(req);
  }

  /** Deletes a leave request through the API. */
  override async deleteLeaveRequest(id: string): Promise<void> {
    return leaveApi.removeLeaveRequest(id);
  }

  /** Lists all hardware from the API. */
  override async getHardware(): Promise<HardwareItem[]> {
    return hardwareApi.getHardware();
  }

  /** Lists hardware assigned to one staff member from the API. */
  override async getHardwareByStaff(staffId: string): Promise<HardwareItem[]> {
    return hardwareApi.getHardware(staffId);
  }

  /** Creates a hardware item through the API. */
  override async addHardware(item: HardwareItem): Promise<HardwareItem> {
    return hardwareApi.addHardware(item);
  }

  /** Saves a hardware item through the API; an item without an assignee is checked in. */
  override async updateHardware(item: HardwareItem): Promise<HardwareItem> {
    return hardwareApi.saveHardware(item);
  }

  /** Archives a hardware item through the API. */
  override async deleteHardware(id: string): Promise<void> {
    return hardwareApi.archiveHardware(id);
  }

  /** Creates an organisation through the API and returns the stored record. */
  override async addOrganisation(organisation: Organisation): Promise<Organisation> {
    return this.saveOrganisation(organisation);
  }

  /** Updates an organisation through the API and returns the stored record. */
  override async updateOrganisation(organisation: Organisation): Promise<Organisation> {
    return this.saveOrganisation(organisation);
  }

  /** Creates a person through the API and returns the stored record. */
  override async savePerson(person: Person): Promise<Person> {
    return this.putPerson({ person });
  }

  /** Updates a person (or only the named fields) through the API and returns the stored record. */
  override async updatePerson(person: Person, fields?: readonly (keyof Person)[]): Promise<Person> {
    return this.putPerson({ person, fields });
  }

  /** Saves a project's relationship fields through the API and returns the stored project. */
  override async updateProjectRelationship(project: Project): Promise<Project> {
    const { id, personIds, involvedAt, strategicValue, leadStaffId, tagIds, fields } = project;
    const sent = { id, personIds, involvedAt, strategicValue, leadStaffId, tagIds, fields };
    const path = `${address('projects', id)}/relationship`;
    return (await apiSend<{ project: Project }>('PUT', path, { project: sent })).project;
  }

  /** Sends a planned set of touchpoints and actions to the API, which saves them in one transaction. */
  override async commitCrmWriteSet(set: CrmWriteSet): Promise<void> {
    const { touchpoints, deleteTouchpointIds, actions, deleteActionIds } = set;
    if (
      touchpoints.length + deleteTouchpointIds.length + actions.length + deleteActionIds.length ===
      0
    )
      return;
    await apiSend('POST', '/crm/write-sets', {
      touchpoints,
      deleteTouchpointIds,
      actions,
      deleteActionIds,
    });
  }

  /** Lists every item (archived included) of a config list, or of a custom field's `cf_` options, from the API. */
  override async getConfigList(key: ConfigListKey): Promise<ConfigItem[]> {
    return (await apiGet<{ items: ConfigItem[] }>(listPath(key))).items;
  }

  /** Creates or overwrites a config list item through the API and returns the stored item. */
  override async saveConfigItem(key: ConfigListKey, item: ConfigItem): Promise<ConfigItem> {
    const path = `${listPath(key)}/${encodeURIComponent(item.id)}`;
    return (await apiSend<{ item: ConfigItem }>('PUT', path, { item })).item;
  }

  /** Archives or restores a config list item through the API. */
  override async archiveConfigItem(
    key: ConfigListKey,
    id: string,
    archived: boolean,
  ): Promise<void> {
    await apiSend('POST', `${listPath(key)}/${encodeURIComponent(id)}/archive`, { archived });
  }

  /** Saves a config list's new item order through the API. */
  override async reorderConfigList(key: ConfigListKey, orderedIds: string[]): Promise<void> {
    await apiSend('PUT', `${listPath(key)}/order`, { orderedIds });
  }

  /** Lists every custom field definition (archived included), each with its options, from the API. */
  override async getCustomFields(): Promise<CustomFieldDefinition[]> {
    return (await apiGet<{ fields: CustomFieldDefinition[] }>('/settings/custom-fields')).fields;
  }

  /** Saves a custom field's settings through the API; the options stored on it are kept. */
  override async saveCustomField(field: CustomFieldDefinition): Promise<void> {
    const { options: _options, ...settings } = field;
    await apiSend('PUT', `/settings/custom-fields/${encodeURIComponent(field.id)}`, {
      field: settings,
    });
  }

  /** Deletes a custom field through the API, with its options and answers. */
  override async deleteCustomField(fieldId: string): Promise<void> {
    await apiSend('DELETE', `/settings/custom-fields/${encodeURIComponent(fieldId)}`);
  }

  private async saveOrganisation(organisation: Organisation): Promise<Organisation> {
    const path = address('organisations', organisation.id);
    return (await apiSend<{ organisation: Organisation }>('PUT', path, { organisation }))
      .organisation;
  }

  private async putPerson(body: {
    person: Person;
    fields?: readonly (keyof Person)[];
  }): Promise<Person> {
    return (await apiSend<{ person: Person }>('PUT', address('people', body.person.id), body))
      .person;
  }
}
