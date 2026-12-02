import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { CONFIG_LIST_KEYS } from '@/config/configLists';
import { db, storage } from '@/lib/firebase';
import {
  organisationUpdate,
  DELETE_FIELD,
  projectRelationshipUpdate,
  personProfileUpdate,
  withoutServerFields,
  type UpdatePayload,
} from '@/services/crmWriteOps';
import type {
  IDataProvider,
  SeedDataset,
  StaffFinancialConfig,
  StaffLeaveAllowanceRecord,
} from '@/services/types';
import type {
  Allocation,
  Organisation,
  ConfigItem,
  ConfigListKey,
  CustomFieldListKey,
  CustomFieldDefinition,
  Touchpoint,
  HardwareItem,
  LeaveAllowance,
  LeaveRequest,
  Office,
  Permission,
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
  Person,
  Team,
  Timesheet,
} from '@/types';
import { getStaffHistoryForDate } from '@/utils/capacity';
import type { CrmWriteSet } from '@/utils/crmWrites';
import { customFieldIdOf, isCustomFieldKey } from '@/utils/customFields';
import { formatDateKey, parseLocalDate } from '@/utils/date';
import { logger } from '@/utils/logger';
import { syncAtMillis } from '@/utils/crmDerived';

const BATCH_WRITE_LIMIT = 450;

type BatchOp =
  | {
      type: 'set';
      ref: DocumentReference;
      data: Record<string, unknown>;
      merge?: boolean;
      mergeFields?: string[];
    }
  | { type: 'update'; ref: DocumentReference; data: Record<string, unknown> }
  | { type: 'delete'; ref: DocumentReference };

/**
 * Firestore-backed implementation of IDataProvider with chunked batching and scoped queries.
 */
export class FirebaseDataProvider implements IDataProvider {
  private async handleCommand<T>(
    promise: Promise<T>,
    operation: string,
    path: string | null = null,
  ): Promise<T> {
    try {
      return await promise;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown database error';
      logger.error(`Firestore ${operation} failed at ${path ?? 'unknown path'}:`, error);
      throw new Error(`Unable to complete ${operation} operation: ${message}`);
    }
  }

  private sanitizeValue(value: unknown): unknown {
    if (value === undefined) return undefined;
    if (value === null || typeof value !== 'object') return value;
    if (value instanceof Date) return value;
    if (Array.isArray(value)) {
      return value.map((item) => this.sanitizeValue(item)).filter((item) => item !== undefined);
    }

    const result: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
      if (entryValue === undefined) continue;
      const sanitizedEntry = this.sanitizeValue(entryValue);
      if (sanitizedEntry !== undefined) {
        result[key] = sanitizedEntry;
      }
    }
    return result;
  }

  /** Maps a stored sync stamp to epoch milliseconds, keeping it on the record only when present. */
  private withSyncMillis<T extends { syncAt?: number }>(data: DocumentData): T {
    const { syncAt, ...rest } = data;
    const millis = syncAtMillis(syncAt);
    return (millis === undefined ? rest : { ...rest, syncAt: millis }) as T;
  }

  private sanitizeRecord<T extends object>(obj: T): Record<string, unknown> {
    return (this.sanitizeValue(obj) as Record<string, unknown>) ?? {};
  }

  private toFirestoreUpdate<T>(payload: UpdatePayload<T>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
      result[key] = value === DELETE_FIELD ? deleteField() : this.sanitizeValue(value);
    }
    return result;
  }

  private async commitChunkedOps(ops: BatchOp[]): Promise<void> {
    for (let i = 0; i < ops.length; i += BATCH_WRITE_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_WRITE_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.type === 'delete') {
          batch.delete(op.ref);
        } else if (op.type === 'update') {
          batch.update(op.ref, op.data);
        } else if (op.mergeFields) {
          batch.set(op.ref, op.data, { mergeFields: op.mergeFields });
        } else if (op.merge) {
          batch.set(op.ref, op.data, { merge: true });
        } else {
          batch.set(op.ref, op.data);
        }
      }
      await batch.commit();
    }
  }

  /**
   * Deletes all documents across root collections, configuration sub-collections, and nested collection groups in chunked batches.
   */
  async wipeDatabase(): Promise<void> {
    const rootCollections = [
      'organisations',
      'touchpoints',
      'people',
      'actions',
      'backgroundJobs',
      'opportunities',
      'staff',
      'projects',
      'allocations',
      'quoteTemplates',
      'timesheets',
      'projectExpenses',
      'hardware',
      'roles',
      'sectors',
      'regions',
      'offices',
      'teams',
      'permissions',
      'rateCard',
      'leave',
      'rate_card',
      // Retired CRM collections, still wiped so older data goes too.
      'clients',
      'stakeholders',
      'engagements',
      'levelHistory',
      'crmDigests',
      'crmJobs',
    ];
    const configSubCollections = [
      'sectors',
      'regions',
      'offices',
      'teams',
      'permissions',
      'roles',
      ...CONFIG_LIST_KEYS,
      'customFields',
      'markets',
      'archetypes',
      'leadershipLevels',
      'organisationUnitTypes',
      'journeyStages',
      'settings',
    ];
    const deepCollections = [
      'quotes',
      'versions',
      'expenses',
      'history',
      'leaveAllowances',
      'leave',
      'allowances',
      'scores',
      'stageHistory',
    ];

    const deleteRefs = async (refs: DocumentReference[], label: string): Promise<void> => {
      if (refs.length === 0) return;
      const ops: BatchOp[] = refs.map((docRef) => ({ type: 'delete', ref: docRef }));
      await this.commitChunkedOps(ops);
      logger.info(`Wiped ${refs.length} doc(s) from ${label}`);
    };

    for (const collName of rootCollections) {
      try {
        const snapshot = await getDocs(collection(db, collName));
        await deleteRefs(
          snapshot.docs.map((d) => d.ref),
          `root:${collName}`,
        );
      } catch (err: unknown) {
        logger.warn(`Failed to wipe root collection ${collName}:`, err);
      }
    }

    for (const subColl of configSubCollections) {
      try {
        const snapshot = await getDocs(collection(db, 'configurations', 'master', subColl));
        await deleteRefs(
          snapshot.docs.map((d) => d.ref),
          `config:${subColl}`,
        );
      } catch (err: unknown) {
        logger.warn(`Failed to wipe config sub-collection ${subColl}:`, err);
      }
    }

    for (const collName of deepCollections) {
      try {
        const snapshot = await getDocs(collectionGroup(db, collName));
        await deleteRefs(
          snapshot.docs.map((d) => d.ref),
          `group:${collName}`,
        );
      } catch (err: unknown) {
        logger.warn(`Failed to deep wipe collection group ${collName}:`, err);
      }
    }
  }

  // --- Organisations ---

  /**
   * Lists all CRM organisations.
   */
  async getOrganisations(): Promise<Organisation[]> {
    return this.handleCommand(
      getDocs(collection(db, 'organisations')).then((s) =>
        s.docs.map((d) => this.withSyncMillis<Organisation>(d.data())),
      ),
      'list',
      'organisations',
    );
  }

  /**
   * Retrieves a single CRM organisation by ID.
   */
  async getOrganisationById(id: string): Promise<Organisation | undefined> {
    return this.handleCommand(
      getDoc(doc(db, 'organisations', id)).then((d) =>
        d.exists() ? this.withSyncMillis<Organisation>(d.data()) : undefined,
      ),
      'get',
      `organisations/${id}`,
    );
  }

  /**
   * Persists a new CRM organisation document.
   */
  async addOrganisation(organisation: Organisation): Promise<Organisation> {
    const sanitized = { ...this.sanitizeRecord(organisation), syncAt: serverTimestamp() };
    await this.handleCommand(
      setDoc(doc(db, 'organisations', organisation.id), sanitized),
      'create',
      `organisations/${organisation.id}`,
    );
    return organisation;
  }

  /**
   * Updates an existing CRM organisation document.
   */
  async updateOrganisation(organisation: Organisation): Promise<Organisation> {
    await this.handleCommand(
      updateDoc(doc(db, 'organisations', organisation.id), {
        ...this.toFirestoreUpdate(organisationUpdate(organisation)),
        syncAt: serverTimestamp(),
      }),
      'update',
      `organisations/${organisation.id}`,
    );
    return organisation;
  }

  // --- Touchpoints ---

  /**
   * Persists a new organisation touchpoint log.
   */
  async addTouchpoint(touchpoint: Touchpoint): Promise<Touchpoint> {
    const sanitized = this.sanitizeRecord(touchpoint);
    await this.handleCommand(
      setDoc(doc(db, 'touchpoints', touchpoint.id), sanitized),
      'create',
      `touchpoints/${touchpoint.id}`,
    );
    return touchpoint;
  }

  // --- CRM relationships ---

  /**
   * Lists every person record, or only `ids` when given.
   */
  async getPeople(ids?: readonly string[]): Promise<Person[]> {
    const wanted = ids ? new Set(ids) : undefined;
    return this.handleCommand(
      getDocs(collection(db, 'people')).then((s) =>
        s.docs
          .map((d) => this.withSyncMillis<Person>(d.data()))
          .filter((p) => !wanted || wanted.has(p.id)),
      ),
      'list',
      'people',
    );
  }

  /**
   * Creates a person record.
   */
  async savePerson(person: Person): Promise<Person> {
    await this.handleCommand(
      setDoc(doc(db, 'people', person.id), {
        ...this.sanitizeRecord(person),
        syncAt: serverTimestamp(),
      }),
      'save',
      `people/${person.id}`,
    );
    return person;
  }

  /**
   * Updates a person's profile fields (or only the given ones) without touching scores, activity or stage.
   */
  async updatePerson(person: Person, fields?: readonly (keyof Person)[]): Promise<Person> {
    await this.handleCommand(
      updateDoc(doc(db, 'people', person.id), {
        ...this.toFirestoreUpdate(personProfileUpdate(person, fields)),
        syncAt: serverTimestamp(),
      }),
      'update',
      `people/${person.id}`,
    );
    return person;
  }

  /**
   * Updates only a project's relationship fields (people, pursuit details, tags, custom fields).
   */
  async updateProjectRelationship(project: Project): Promise<Project> {
    await this.handleCommand(
      updateDoc(doc(db, 'projects', project.id), {
        ...this.toFirestoreUpdate(projectRelationshipUpdate(project)),
        syncAt: serverTimestamp(),
      }),
      'update',
      `projects/${project.id}`,
    );
    return project;
  }

  /**
   * Writes a planned CRM change (touchpoints, actions, deletions) in one batch.
   */
  async commitCrmWriteSet(set: CrmWriteSet): Promise<void> {
    const ops: BatchOp[] = [
      ...set.touchpoints.map<BatchOp>((e) => ({
        type: 'set',
        ref: doc(db, 'touchpoints', e.id),
        data: this.sanitizeRecord(e),
      })),
      ...set.deleteTouchpointIds.map<BatchOp>((id) => ({
        type: 'delete',
        ref: doc(db, 'touchpoints', id),
      })),
      ...set.actions.map<BatchOp>((a) => ({
        type: 'set',
        ref: doc(db, 'actions', a.id),
        data: this.sanitizeRecord(a),
      })),
      ...set.deleteActionIds.map<BatchOp>((id) => ({
        type: 'delete',
        ref: doc(db, 'actions', id),
      })),
    ];
    if (ops.length === 0) return;
    await this.handleCommand(this.commitChunkedOps(ops), 'commit', 'crm');
  }

  // --- Projects ---

  /**
   * Lists all agency projects.
   */
  async getProjects(): Promise<Project[]> {
    return this.handleCommand(
      getDocs(collection(db, 'projects')).then((s) =>
        s.docs.map((d) => this.withSyncMillis<Project>(d.data())),
      ),
      'list',
      'projects',
    );
  }

  /**
   * Lists projects for the CRM from Firestore, where the triggers store the derived fields; only `ids` when given.
   */
  async getCrmProjects(ids?: readonly string[]): Promise<Project[]> {
    const projects = await this.getProjects();
    if (!ids) return projects;
    const wanted = new Set(ids);
    return projects.filter((p) => wanted.has(p.id));
  }

  /**
   * Lists projects linked to a specific organisation.
   */
  async getProjectsByOrganisation(organisationId: string): Promise<Project[]> {
    return this.handleCommand(
      getDocs(
        query(collection(db, 'projects'), where('organisationId', '==', organisationId)),
      ).then((s) => s.docs.map((d) => this.withSyncMillis<Project>(d.data()))),
      'list',
      'projects',
    );
  }

  /**
   * Retrieves a single project by ID.
   */
  async getProjectById(id: string): Promise<Project | undefined> {
    return this.handleCommand(
      getDoc(doc(db, 'projects', id)).then((d) =>
        d.exists() ? this.withSyncMillis<Project>(d.data()) : undefined,
      ),
      'get',
      `projects/${id}`,
    );
  }

  /**
   * Creates a new project document.
   */
  async addProject(project: Project): Promise<Project> {
    const sanitized = {
      ...this.sanitizeRecord(withoutServerFields('projects', project)),
      syncAt: serverTimestamp(),
    };
    await this.handleCommand(
      setDoc(doc(db, 'projects', project.id), sanitized),
      'create',
      `projects/${project.id}`,
    );
    return project;
  }

  /**
   * Updates an existing project document.
   */
  async updateProject(project: Project): Promise<Project> {
    const sanitized = {
      ...this.sanitizeRecord(withoutServerFields('projects', project)),
      syncAt: serverTimestamp(),
    };
    await this.handleCommand(
      updateDoc(doc(db, 'projects', project.id), sanitized),
      'update',
      `projects/${project.id}`,
    );
    return project;
  }

  /**
   * Updates a project's workflow status and returns the refreshed record.
   */
  async updateProjectStatus(id: string, status: ProjectStatus): Promise<Project | undefined> {
    await this.handleCommand(
      updateDoc(doc(db, 'projects', id), { status, syncAt: serverTimestamp() }),
      'update',
      `projects/${id}`,
    );
    return this.getProjectById(id);
  }

  // --- Project Expenses ---

  /**
   * Lists actual expenses recorded under a project.
   */
  async getProjectExpenses(projectId: string): Promise<ProjectExpense[]> {
    return this.handleCommand(
      getDocs(collection(db, 'projects', projectId, 'expenses')).then((s) =>
        s.docs.map((d) => d.data() as ProjectExpense),
      ),
      'list',
      `projects/${projectId}/expenses`,
    );
  }

  /**
   * Adds an actual expense item to a project sub-collection.
   */
  async addProjectExpense(expense: ProjectExpense): Promise<ProjectExpense> {
    if (!expense.projectId) {
      throw new Error('Expense must have a projectId');
    }
    const sanitized = this.sanitizeRecord(expense);
    await this.handleCommand(
      setDoc(doc(db, 'projects', expense.projectId, 'expenses', expense.id), sanitized),
      'create',
      `projects/${expense.projectId}/expenses/${expense.id}`,
    );
    return expense;
  }

  /**
   * Deletes an actual expense item from a project.
   */
  async deleteProjectExpense(projectId: string, id: string): Promise<void> {
    await this.handleCommand(
      deleteDoc(doc(db, 'projects', projectId, 'expenses', id)),
      'delete',
      `projects/${projectId}/expenses/${id}`,
    );
  }

  /**
   * Computes productive allocated hours and uplifted internal cost for a project using batched staff history lookups.
   */
  async calculateProjectBurnRate(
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

  // --- Staff ---

  /**
   * Lists all staff records.
   */
  async getStaff(): Promise<Staff[]> {
    return this.handleCommand(
      getDocs(collection(db, 'staff')).then((s) => s.docs.map((d) => d.data() as Staff)),
      'list',
      'staff',
    );
  }

  /**
   * Looks up a single staff record by email without fetching the entire directory.
   */
  async getStaffByEmail(email: string): Promise<Staff | undefined> {
    return this.handleCommand(
      getDocs(query(collection(db, 'staff'), where('email', '==', email), limit(1))).then((s) =>
        s.empty ? undefined : (s.docs[0].data() as Staff),
      ),
      'get',
      `staff?email=${email}`,
    );
  }

  /**
   * Retrieves rate and capacity history records for one staff member or all staff.
   */
  async getStaffHistory(staffId: string): Promise<StaffHistory[]> {
    if (staffId === 'all') {
      return this.handleCommand(
        getDocs(collectionGroup(db, 'history')).then((s) =>
          s.docs.map((d) => d.data() as StaffHistory),
        ),
        'list',
        'staffHistory (collectionGroup)',
      );
    }
    return this.handleCommand(
      getDocs(collection(db, 'staff', staffId, 'history')).then((s) =>
        s.docs.map((d) => d.data() as StaffHistory),
      ),
      'list',
      `staff/${staffId}/history`,
    );
  }

  /**
   * Aggregates the effective staff financial/capacity config for a given YYYY-MM-DD date.
   */
  async getStaffConfigForDate(staffId: string, date: string): Promise<StaffHistory | undefined> {
    const history = await this.getStaffHistory(staffId);
    return getStaffHistoryForDate(staffId, date, history);
  }

  /**
   * Lists configured agency teams.
   */
  async getTeams(): Promise<Team[]> {
    return this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', 'teams')).then((s) =>
        s.docs.map((d) => d.data() as Team),
      ),
      'list',
      'configurations/master/teams',
    );
  }

  /**
   * Lists all staff leave requests across the agency.
   */
  async getLeaveRequests(): Promise<LeaveRequest[]> {
    return this.handleCommand(
      getDocs(collectionGroup(db, 'leave')).then((s) =>
        s.docs.map((d) => d.data() as LeaveRequest),
      ),
      'list',
      'leave (collectionGroup)',
    );
  }

  /**
   * Lists leave requests scoped to a single staff member's sub-collection.
   */
  async getLeaveRequestsByStaff(staffId: string): Promise<LeaveRequest[]> {
    return this.handleCommand(
      getDocs(collection(db, 'staff', staffId, 'leave')).then((s) =>
        s.docs.map((d) => d.data() as LeaveRequest),
      ),
      'list',
      `staff/${staffId}/leave`,
    );
  }

  /**
   * Retrieves annual leave allowances for a staff member or all staff.
   */
  async getStaffAllowances(staffId?: string): Promise<StaffLeaveAllowanceRecord[]> {
    if (staffId) {
      return this.handleCommand(
        getDocs(collection(db, 'staff', staffId, 'leaveAllowances')).then((s) =>
          s.docs.map((d) => ({
            ...(d.data() as LeaveAllowance),
            staffId,
          })),
        ),
        'list',
        `staff/${staffId}/leaveAllowances`,
      );
    }
    const snapshot = await this.handleCommand(
      getDocs(collectionGroup(db, 'leaveAllowances')),
      'list',
      'leaveAllowances (collectionGroup)',
    );
    return snapshot.docs.map((d) => ({
      ...(d.data() as LeaveAllowance),
      staffId: d.ref.parent.parent?.id,
    }));
  }

  /**
   * Upserts a staff member's leave allowance for a specific calendar year.
   */
  async updateStaffAllowance(staffId: string, allowance: LeaveAllowance): Promise<void> {
    const sanitized = this.sanitizeRecord(allowance);
    await this.handleCommand(
      setDoc(doc(db, 'staff', staffId, 'leaveAllowances', allowance.year.toString()), sanitized),
      'update',
      `staff/${staffId}/leaveAllowances/${allowance.year}`,
    );
  }

  /**
   * Creates a leave request and refreshes the staff member's leave summary counters.
   */
  async addLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    const sanitized = this.sanitizeRecord(req);
    await this.handleCommand(
      setDoc(doc(db, 'staff', req.staffId, 'leave', req.id), sanitized),
      'create',
      `staff/${req.staffId}/leave/${req.id}`,
    );
    await this.updateStaffLeaveStats(req.staffId);
    return req;
  }

  /**
   * Updates a leave request and refreshes the staff member's leave summary counters.
   */
  async updateLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    const sanitized = this.sanitizeRecord(req);
    await this.handleCommand(
      updateDoc(doc(db, 'staff', req.staffId, 'leave', req.id), sanitized),
      'update',
      `staff/${req.staffId}/leave/${req.id}`,
    );
    await this.updateStaffLeaveStats(req.staffId);
    return req;
  }

  /**
   * Deletes a leave request by ID and refreshes the owning staff member's leave summary.
   */
  async deleteLeaveRequest(id: string): Promise<void> {
    const snapshot = await this.handleCommand(
      getDocs(query(collectionGroup(db, 'leave'), where('id', '==', id))),
      'get',
      `leave?id=${id}`,
    );
    if (!snapshot.empty) {
      const firstDoc = snapshot.docs[0];
      const docRef = firstDoc.ref;
      const staffId = docRef.parent.parent?.id;
      await this.handleCommand(deleteDoc(docRef), 'delete', docRef.path);
      if (staffId) await this.updateStaffLeaveStats(staffId);
    }
  }

  private async updateStaffLeaveStats(staffId: string): Promise<void> {
    const leaveSnapshot = await getDocs(collection(db, 'staff', staffId, 'leave'));
    const leaves = leaveSnapshot.docs.map((d) => d.data() as LeaveRequest);

    const currentYear = new Date().getFullYear();
    const annualLeaves = leaves.filter(
      (l) => l.leaveType === 'Annual' && parseLocalDate(l.startDate).getFullYear() === currentYear,
    );

    const taken = annualLeaves
      .filter((l) => l.status === 'Approved')
      .reduce((acc, curr) => acc + curr.totalHours, 0);
    const pending = annualLeaves
      .filter((l) => l.status === 'Pending')
      .reduce((acc, curr) => acc + curr.totalHours, 0);

    const allowanceDoc = await getDoc(
      doc(db, 'staff', staffId, 'leaveAllowances', currentYear.toString()),
    );
    const allowance = allowanceDoc.exists() ? (allowanceDoc.data() as LeaveAllowance) : null;
    const totalAllowance = allowance
      ? (allowance.base || 0) +
        (allowance.brought || 0) -
        (allowance.sold || 0) +
        (allowance.carryOver || 0)
      : 0;

    const remaining = Math.max(0, totalAllowance - taken - pending);

    await updateDoc(doc(db, 'staff', staffId), {
      leaveStats: { taken, pending, remaining },
    });
  }

  // --- Admin ---

  /**
   * Creates a new team configuration entry.
   */
  async addTeam(team: Team): Promise<Team> {
    const sanitized = this.sanitizeRecord(team);
    await this.handleCommand(
      setDoc(doc(db, 'configurations', 'master', 'teams', team.id), sanitized),
      'create',
      `configurations/master/teams/${team.id}`,
    );
    return team;
  }

  /**
   * Updates an existing team configuration entry.
   */
  async updateTeam(team: Team): Promise<Team> {
    const sanitized = this.sanitizeRecord(team);
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'teams', team.id), sanitized),
      'update',
      `configurations/master/teams/${team.id}`,
    );
    return team;
  }

  /**
   * Soft-archives a team configuration entry.
   */
  async deleteTeam(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'teams', id), { archived: true }),
      'update',
      `configurations/master/teams/${id}`,
    );
  }

  /**
   * Creates a staff profile along with its leave allowances and initial financial history record.
   */
  async addStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> {
    const { leaveAllowances, ...staffData } = staff;
    const sanitized = this.sanitizeRecord(staffData);
    await this.handleCommand(
      setDoc(doc(db, 'staff', staff.id), sanitized),
      'create',
      `staff/${staff.id}`,
    );

    if (leaveAllowances) {
      for (const allowance of leaveAllowances) {
        await this.updateStaffAllowance(staff.id, allowance);
      }
    }

    const historyId = `hist_${Date.now()}`;
    const history: StaffHistory = {
      id: historyId,
      staffId: staff.id,
      effectiveDate: staff.startDate,
      hourlyRate: config.hourlyRate,
      weeklyCapacity: config.weeklyCapacity,
      targetUtilization: config.targetUtilization,
    };
    await this.handleCommand(
      setDoc(doc(db, 'staff', staff.id, 'history', historyId), this.sanitizeRecord(history)),
      'create',
      `staff/${staff.id}/history/${historyId}`,
    );
    return staff;
  }

  /**
   * Updates a staff record, syncs leave allowances, and appends a delta financial history entry if changed.
   */
  async updateStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> {
    const { leaveAllowances, ...staffData } = staff;
    const sanitized = this.sanitizeRecord(staffData);
    if (staffData.lineManagerId === undefined) {
      sanitized.lineManagerId = deleteField();
    }
    if (staffData.endDate === undefined) {
      sanitized.endDate = deleteField();
    }

    await this.handleCommand(
      updateDoc(doc(db, 'staff', staff.id), sanitized),
      'update',
      `staff/${staff.id}`,
    );

    if (leaveAllowances) {
      for (const allowance of leaveAllowances) {
        await this.updateStaffAllowance(staff.id, allowance);
      }
    }

    const today = formatDateKey(new Date());
    const current = await this.getStaffConfigForDate(staff.id, today);

    const delta: Partial<StaffHistory> = {};
    if (!current || current.hourlyRate !== config.hourlyRate) delta.hourlyRate = config.hourlyRate;
    if (!current || current.weeklyCapacity !== config.weeklyCapacity) {
      delta.weeklyCapacity = config.weeklyCapacity;
    }
    if (!current || current.targetUtilization !== config.targetUtilization) {
      delta.targetUtilization = config.targetUtilization;
    }

    if (Object.keys(delta).length > 0) {
      const history = await this.getStaffHistory(staff.id);
      const existingToday = history.find((h) => h.effectiveDate === today);

      if (existingToday) {
        await this.handleCommand(
          updateDoc(
            doc(db, 'staff', staff.id, 'history', existingToday.id),
            this.sanitizeRecord(delta),
          ),
          'update',
          `staff/${staff.id}/history/${existingToday.id}`,
        );
      } else {
        const historyId = `hist_${Date.now()}`;
        const historyObj: StaffHistory = {
          id: historyId,
          staffId: staff.id,
          effectiveDate: today,
          ...delta,
        };
        await this.handleCommand(
          setDoc(doc(db, 'staff', staff.id, 'history', historyId), this.sanitizeRecord(historyObj)),
          'create',
          `staff/${staff.id}/history/${historyId}`,
        );
      }
    }
    return staff;
  }

  /**
   * Applies partial profile updates (such as avatarUrl or authUid) to a staff record.
   */
  async updateStaffProfile(staffId: string, updates: Partial<Staff>): Promise<void> {
    const sanitized = this.sanitizeRecord(updates);
    await this.handleCommand(
      updateDoc(doc(db, 'staff', staffId), sanitized),
      'update',
      `staff/${staffId}`,
    );
  }

  /**
   * Records a Firebase Auth UID to staff ID mapping document.
   */
  async updateUidMapping(uid: string, staffId: string): Promise<void> {
    await this.handleCommand(
      setDoc(doc(db, 'uid_to_staff', uid), { staffId }),
      'create',
      `uid_to_staff/${uid}`,
    );
  }

  /**
   * Soft-archives a staff member.
   */
  async deleteStaff(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'staff', id), { archived: true }),
      'update',
      `staff/${id}`,
    );
  }

  // --- Locations ---

  /**
   * Lists configured geographical regions.
   */
  async getRegions(): Promise<Region[]> {
    return this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', 'regions')).then((s) =>
        s.docs.map((d) => d.data() as Region),
      ),
      'list',
      'configurations/master/regions',
    );
  }

  /**
   * Creates a new region configuration entry.
   */
  async addRegion(region: Region): Promise<Region> {
    const sanitized = this.sanitizeRecord(region);
    await this.handleCommand(
      setDoc(doc(db, 'configurations', 'master', 'regions', region.id), sanitized),
      'create',
      `configurations/master/regions/${region.id}`,
    );
    return region;
  }

  /**
   * Updates an existing region configuration entry.
   */
  async updateRegion(region: Region): Promise<Region> {
    const sanitized = this.sanitizeRecord(region);
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'regions', region.id), sanitized),
      'update',
      `configurations/master/regions/${region.id}`,
    );
    return region;
  }

  /**
   * Soft-archives a region configuration entry.
   */
  async deleteRegion(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'regions', id), { archived: true }),
      'update',
      `configurations/master/regions/${id}`,
    );
  }

  /**
   * Lists configured physical offices.
   */
  async getOffices(): Promise<Office[]> {
    return this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', 'offices')).then((s) =>
        s.docs.map((d) => d.data() as Office),
      ),
      'list',
      'configurations/master/offices',
    );
  }

  /**
   * Creates a new office configuration entry.
   */
  async addOffice(office: Office): Promise<Office> {
    const sanitized = this.sanitizeRecord(office);
    await this.handleCommand(
      setDoc(doc(db, 'configurations', 'master', 'offices', office.id), sanitized),
      'create',
      `configurations/master/offices/${office.id}`,
    );
    return office;
  }

  /**
   * Updates an existing office configuration entry.
   */
  async updateOffice(office: Office): Promise<Office> {
    const sanitized = this.sanitizeRecord(office);
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'offices', office.id), sanitized),
      'update',
      `configurations/master/offices/${office.id}`,
    );
    return office;
  }

  /**
   * Soft-archives an office configuration entry.
   */
  async deleteOffice(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'offices', id), { archived: true }),
      'update',
      `configurations/master/offices/${id}`,
    );
  }

  // --- Hardware ---

  /**
   * Lists all hardware inventory items.
   */
  async getHardware(): Promise<HardwareItem[]> {
    return this.handleCommand(
      getDocs(collection(db, 'hardware')).then((s) => s.docs.map((d) => d.data() as HardwareItem)),
      'list',
      'hardware',
    );
  }

  /**
   * Lists hardware items currently assigned to a specific staff member.
   */
  async getHardwareByStaff(staffId: string): Promise<HardwareItem[]> {
    return this.handleCommand(
      getDocs(query(collection(db, 'hardware'), where('assignedUserId', '==', staffId))).then((s) =>
        s.docs.map((d) => d.data() as HardwareItem),
      ),
      'list',
      'hardware',
    );
  }

  /**
   * Adds a new hardware inventory item.
   */
  async addHardware(item: HardwareItem): Promise<HardwareItem> {
    const sanitized = this.sanitizeRecord(item);
    await this.handleCommand(
      setDoc(doc(db, 'hardware', item.id), sanitized),
      'create',
      `hardware/${item.id}`,
    );
    return item;
  }

  /**
   * Updates a hardware item, clearing assignedUserId in Firestore when unassigned.
   */
  async updateHardware(item: HardwareItem): Promise<HardwareItem> {
    const sanitized = this.sanitizeRecord(item);
    if (item.assignedUserId === undefined) {
      sanitized.assignedUserId = deleteField();
    }
    await this.handleCommand(
      updateDoc(doc(db, 'hardware', item.id), sanitized),
      'update',
      `hardware/${item.id}`,
    );
    return item;
  }

  /**
   * Soft-archives a hardware item.
   */
  async deleteHardware(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'hardware', id), { archived: true }),
      'update',
      `hardware/${id}`,
    );
  }

  // --- Allocations ---

  /**
   * Lists all resource allocations across projects and staff.
   */
  async getAllocations(): Promise<Allocation[]> {
    return this.handleCommand(
      getDocs(collection(db, 'allocations')).then((s) => s.docs.map((d) => d.data() as Allocation)),
      'list',
      'allocations',
    );
  }

  /**
   * Lists allocations belonging to a single project.
   */
  async getAllocationsByProject(projectId: string): Promise<Allocation[]> {
    return this.handleCommand(
      getDocs(query(collection(db, 'allocations'), where('projectId', '==', projectId))).then((s) =>
        s.docs.map((d) => d.data() as Allocation),
      ),
      'list',
      'allocations',
    );
  }

  /**
   * Lists allocations belonging to a single staff member.
   */
  async getAllocationsByStaff(staffId: string): Promise<Allocation[]> {
    return this.handleCommand(
      getDocs(query(collection(db, 'allocations'), where('staffId', '==', staffId))).then((s) =>
        s.docs.map((d) => d.data() as Allocation),
      ),
      'list',
      'allocations',
    );
  }

  /**
   * Persists a new resource allocation block.
   */
  async addAllocation(alloc: Allocation): Promise<Allocation> {
    const sanitized = this.sanitizeRecord(alloc);
    await this.handleCommand(
      setDoc(doc(db, 'allocations', alloc.id), sanitized),
      'create',
      `allocations/${alloc.id}`,
    );
    return alloc;
  }

  /**
   * Updates an existing resource allocation block.
   */
  async updateAllocation(alloc: Allocation): Promise<Allocation> {
    const sanitized = this.sanitizeRecord(alloc);
    await this.handleCommand(
      updateDoc(doc(db, 'allocations', alloc.id), sanitized),
      'update',
      `allocations/${alloc.id}`,
    );
    return alloc;
  }

  /**
   * Deletes a resource allocation block.
   */
  async deleteAllocation(id: string): Promise<void> {
    await this.handleCommand(deleteDoc(doc(db, 'allocations', id)), 'delete', `allocations/${id}`);
  }

  // --- Timesheets ---

  /**
   * Lists all timesheet entries.
   */
  async getTimesheets(): Promise<Timesheet[]> {
    return this.handleCommand(
      getDocs(collection(db, 'timesheets')).then((s) => s.docs.map((d) => d.data() as Timesheet)),
      'list',
      'timesheets',
    );
  }

  // --- Commercials ---

  /**
   * Lists configured industry sectors.
   */
  async getSectors(): Promise<Sector[]> {
    return this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', 'sectors')).then((s) =>
        s.docs.map((d) => d.data() as Sector),
      ),
      'list',
      'configurations/master/sectors',
    );
  }

  /**
   * Creates a new industry sector configuration entry.
   */
  async addSector(sector: Sector): Promise<Sector> {
    const sanitized = this.sanitizeRecord(sector);
    await this.handleCommand(
      setDoc(doc(db, 'configurations', 'master', 'sectors', sector.id), sanitized),
      'create',
      `configurations/master/sectors/${sector.id}`,
    );
    return sector;
  }

  /**
   * Updates an existing industry sector configuration entry.
   */
  async updateSector(sector: Sector): Promise<Sector> {
    const sanitized = this.sanitizeRecord(sector);
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'sectors', sector.id), sanitized),
      'update',
      `configurations/master/sectors/${sector.id}`,
    );
    return sector;
  }

  /**
   * Soft-archives an industry sector configuration entry.
   */
  async deleteSector(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'sectors', id), { archived: true }),
      'update',
      `configurations/master/sectors/${id}`,
    );
  }

  /**
   * Lists quote versions for a specific project or across all projects.
   */
  async getQuotesByProject(projectId: string): Promise<Quote[]> {
    const qBase = collectionGroup(db, 'versions');
    const qFinal = projectId === 'all' ? qBase : query(qBase, where('projectId', '==', projectId));

    return this.handleCommand(
      getDocs(qFinal).then((s) => s.docs.map((d) => d.data() as Quote)),
      'list',
      `quotes (collectionGroup for ${projectId})`,
    );
  }

  /**
   * Retrieves a single quote version by ID.
   */
  async getQuoteById(id: string): Promise<Quote | undefined> {
    return this.handleCommand(
      getDocs(query(collectionGroup(db, 'versions'), where('id', '==', id), limit(1))).then((s) =>
        s.docs.length > 0 ? (s.docs[0].data() as Quote) : undefined,
      ),
      'get',
      `quotes/${id} (collectionGroup)`,
    );
  }

  /**
   * Atomically creates a quote group header (if missing) and its version document in one batch.
   */
  async addQuote(quote: Quote): Promise<Quote> {
    if (!quote.projectId) throw new Error('Quote must have a projectId to be saved.');
    if (!quote.quoteGroupId) throw new Error('Quote must have a quoteGroupId to be saved.');

    const sanitized = this.sanitizeRecord(quote);
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId),
      { id: quote.quoteGroupId, projectId: quote.projectId },
      { merge: true },
    );
    batch.set(
      doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId, 'versions', quote.id),
      sanitized,
    );

    await this.handleCommand(
      batch.commit(),
      'create',
      `projects/${quote.projectId}/quotes/${quote.quoteGroupId}/versions/${quote.id}`,
    );
    return quote;
  }

  /**
   * Updates an existing quote version document.
   */
  async updateQuote(quote: Quote): Promise<Quote> {
    if (!quote.projectId) throw new Error('Quote must have a projectId to be updated.');
    if (!quote.quoteGroupId) throw new Error('Quote must have a quoteGroupId to be updated.');

    const sanitized = this.sanitizeRecord(quote);
    await this.handleCommand(
      updateDoc(
        doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId, 'versions', quote.id),
        sanitized,
      ),
      'update',
      `projects/${quote.projectId}/quotes/${quote.quoteGroupId}/versions/${quote.id}`,
    );
    return quote;
  }

  /**
   * Atomically marks a quote Approved and transitions pre-active projects (Lead, Quoting, With Client) to Active.
   */
  async approveQuoteAndActivateProject(quote: Quote, project: Project): Promise<void> {
    if (!quote.projectId || !quote.quoteGroupId) {
      throw new Error('Quote is missing projectId or quoteGroupId.');
    }

    const batch = writeBatch(db);
    batch.update(
      doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId, 'versions', quote.id),
      { status: 'Approved' },
    );

    if (
      project.status === 'Lead' ||
      project.status === 'Quoting' ||
      project.status === 'With Client'
    ) {
      batch.update(doc(db, 'projects', project.id), {
        status: 'Active',
        syncAt: serverTimestamp(),
      });
    }

    await this.handleCommand(batch.commit(), 'update', `approveQuote/${quote.id}`);
  }

  /**
   * Lists reusable quote templates.
   */
  async getQuoteTemplates(): Promise<QuoteTemplate[]> {
    return this.handleCommand(
      getDocs(collection(db, 'quoteTemplates')).then((s) =>
        s.docs.map((d) => d.data() as QuoteTemplate),
      ),
      'list',
      'quoteTemplates',
    );
  }

  // --- Config lists & settings ---

  /**
   * Lists every item (including archived) of an admin-managed config list.
   */
  async getConfigList(key: ConfigListKey): Promise<ConfigItem[]> {
    return this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', key)).then((s) =>
        s.docs.map((d) => d.data() as ConfigItem),
      ),
      'list',
      `configurations/master/${key}`,
    );
  }

  private customFieldRef(fieldId: string) {
    return doc(db, 'configurations', 'master', 'customFields', fieldId);
  }

  /**
   * Rewrites a custom field's options in a transaction, leaving its settings as stored.
   */
  private async updateFieldOptions(
    key: CustomFieldListKey,
    change: (options: ConfigItem[]) => ConfigItem[],
  ): Promise<void> {
    const ref = this.customFieldRef(customFieldIdOf(key));
    await this.handleCommand(
      runTransaction(db, async (tx) => {
        const stored = (await tx.get(ref)).data() as CustomFieldDefinition | undefined;
        if (!stored) throw new Error(`Custom field ${ref.id} not found`);
        tx.update(ref, {
          options: change(stored.options ?? []).map((o) => this.sanitizeRecord(o)),
        });
      }),
      'update',
      `configurations/master/customFields/${ref.id}`,
    );
  }

  /**
   * Creates or overwrites a config list item.
   */
  async saveConfigItem(key: ConfigListKey, item: ConfigItem): Promise<ConfigItem> {
    if (isCustomFieldKey(key)) {
      await this.updateFieldOptions(key, (options) =>
        options.some((o) => o.id === item.id)
          ? options.map((o) => (o.id === item.id ? item : o))
          : [...options, item],
      );
      return item;
    }
    await this.handleCommand(
      setDoc(doc(db, 'configurations', 'master', key, item.id), this.sanitizeRecord(item)),
      'save',
      `configurations/master/${key}/${item.id}`,
    );
    return item;
  }

  /**
   * Archives or restores a config list item without deleting it.
   */
  async archiveConfigItem(key: ConfigListKey, id: string, archived: boolean): Promise<void> {
    if (isCustomFieldKey(key)) {
      await this.updateFieldOptions(key, (options) =>
        options.map((o) => (o.id === id ? { ...o, archived } : o)),
      );
      return;
    }
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', key, id), { archived }),
      'update',
      `configurations/master/${key}/${id}`,
    );
  }

  /**
   * Lists every custom field definition (including archived), each with its options.
   */
  async getCustomFields(): Promise<CustomFieldDefinition[]> {
    return this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', 'customFields')).then((s) =>
        s.docs.map((d) => d.data() as CustomFieldDefinition),
      ),
      'list',
      'configurations/master/customFields',
    );
  }

  /**
   * Creates or overwrites a custom field's settings, keeping the options already stored on it.
   */
  async saveCustomField(field: CustomFieldDefinition): Promise<void> {
    const ref = this.customFieldRef(field.id);
    const { options: _options, ...settings } = field;
    await this.handleCommand(
      runTransaction(db, async (tx) => {
        const stored = (await tx.get(ref)).data() as CustomFieldDefinition | undefined;
        tx.set(ref, this.sanitizeRecord({ ...settings, options: stored?.options ?? [] }));
      }),
      'save',
      `configurations/master/customFields/${field.id}`,
    );
  }

  /**
   * Permanently deletes a custom field with its options (only used when no record holds an answer).
   */
  async deleteCustomField(fieldId: string): Promise<void> {
    await this.handleCommand(
      deleteDoc(this.customFieldRef(fieldId)),
      'delete',
      `customFields/${fieldId}`,
    );
  }

  /**
   * Persists a new item order for a config list in one batch.
   */
  async reorderConfigList(key: ConfigListKey, orderedIds: string[]): Promise<void> {
    if (isCustomFieldKey(key)) {
      const position = new Map(orderedIds.map((id, index) => [id, index + 1]));
      await this.updateFieldOptions(key, (options) =>
        options.map((o) => ({ ...o, order: position.get(o.id) ?? o.order })),
      );
      return;
    }
    const ops: BatchOp[] = orderedIds.map((id, index) => ({
      type: 'set',
      ref: doc(db, 'configurations', 'master', key, id),
      data: { order: index + 1 },
      merge: true,
    }));
    await this.handleCommand(this.commitChunkedOps(ops), 'reorder', `configurations/master/${key}`);
  }

  // --- Roles ---

  /**
   * Retrieves role rate cards; pass 'all' for full admin list or a YYYY-MM-DD date for active effective roles.
   */
  async getRoles(date: string): Promise<StaffRole[]> {
    const roles = await this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', 'roles')).then((s) =>
        s.docs.map((d) => d.data() as StaffRole),
      ),
      'list',
      'configurations/master/roles',
    );

    if (!date || date === 'all') {
      return roles;
    }

    const targetDate = date.slice(0, 10);
    const activeEffective = roles
      .filter((role) => !role.archived && role.effectiveDate.slice(0, 10) <= targetDate)
      .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

    const latestByRoleAndBand = new Map<string, StaffRole>();
    for (const role of activeEffective) {
      latestByRoleAndBand.set(`${role.roleName}::${role.band}`, role);
    }
    return Array.from(latestByRoleAndBand.values());
  }

  /**
   * Creates a role rate card definition.
   */
  async addRole(item: StaffRole): Promise<StaffRole> {
    const sanitized = this.sanitizeRecord(item);
    await this.handleCommand(
      setDoc(doc(db, 'configurations', 'master', 'roles', item.id), sanitized),
      'create',
      `configurations/master/roles/${item.id}`,
    );
    return item;
  }

  /**
   * Updates an existing role rate card definition.
   */
  async updateRole(item: StaffRole): Promise<StaffRole> {
    const sanitized = this.sanitizeRecord(item);
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'roles', item.id), sanitized),
      'update',
      `configurations/master/roles/${item.id}`,
    );
    return item;
  }

  /**
   * Soft-archives a role rate card definition.
   */
  async deleteRole(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'roles', id), { archived: true }),
      'update',
      `configurations/master/roles/${id}`,
    );
  }

  // --- Permissions ---

  /**
   * Lists configured RBAC permission sets.
   */
  async getPermissions(): Promise<Permission[]> {
    return this.handleCommand(
      getDocs(collection(db, 'configurations', 'master', 'permissions')).then((s) =>
        s.docs.map((d) => d.data() as Permission),
      ),
      'list',
      'configurations/master/permissions',
    );
  }

  /**
   * Creates a new RBAC permission set.
   */
  async addPermission(permission: Permission): Promise<Permission> {
    const sanitized = this.sanitizeRecord(permission);
    await this.handleCommand(
      setDoc(doc(db, 'configurations', 'master', 'permissions', permission.id), sanitized),
      'create',
      `configurations/master/permissions/${permission.id}`,
    );
    return permission;
  }

  /**
   * Updates an existing RBAC permission set.
   */
  async updatePermission(permission: Permission): Promise<Permission> {
    const sanitized = this.sanitizeRecord(permission);
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'permissions', permission.id), sanitized),
      'update',
      `configurations/master/permissions/${permission.id}`,
    );
    return permission;
  }

  /**
   * Soft-archives an RBAC permission set.
   */
  async deletePermission(id: string): Promise<void> {
    await this.handleCommand(
      updateDoc(doc(db, 'configurations', 'master', 'permissions', id), { archived: true }),
      'update',
      `configurations/master/permissions/${id}`,
    );
  }

  // --- Media ---

  /**
   * Uploads a staff avatar image to Firebase Storage and updates the staff record's avatarUrl.
   */
  async uploadProfilePicture(staffId: string, file: File): Promise<string> {
    const fileRef = ref(storage, `profile_pictures/${staffId}_${Date.now()}`);
    await this.handleCommand(uploadBytes(fileRef, file), 'write', fileRef.fullPath);
    const downloadUrl = await getDownloadURL(fileRef);

    await this.handleCommand(
      updateDoc(doc(db, 'staff', staffId), { avatarUrl: downloadUrl }),
      'update',
      `staff/${staffId}`,
    );

    return downloadUrl;
  }

  // --- System ---

  /**
   * Seeds initial demo/development collections using chunked Firestore write batches.
   */
  async seedDatabase(data: SeedDataset): Promise<void> {
    const ops: BatchOp[] = [];

    const addSimpleCollection = <T extends { id: string }>(collName: string, list?: T[]): void => {
      if (!list) return;
      for (const item of list) {
        ops.push({
          type: 'set',
          ref: doc(db, collName, item.id),
          data: this.sanitizeRecord(item),
        });
      }
    };

    addSimpleCollection('organisations', data.ORGANISATIONS);
    addSimpleCollection('touchpoints', data.TOUCHPOINTS);
    addSimpleCollection('people', data.PEOPLE);

    addSimpleCollection('actions', data.ACTIONS);
    addSimpleCollection('projects', data.PROJECTS);
    addSimpleCollection('allocations', data.ALLOCATIONS);
    addSimpleCollection('quoteTemplates', data.QUOTE_TEMPLATES);
    addSimpleCollection('timesheets', data.TIMESHEETS);
    addSimpleCollection('hardware', data.HARDWARE);

    if (data.STAFF) {
      for (const member of data.STAFF) {
        const { leaveAllowances, ...rest } = member;
        ops.push({
          type: 'set',
          ref: doc(db, 'staff', member.id),
          data: this.sanitizeRecord(rest),
        });
        if (leaveAllowances) {
          for (const allowance of leaveAllowances) {
            ops.push({
              type: 'set',
              ref: doc(db, 'staff', member.id, 'leaveAllowances', allowance.year.toString()),
              data: this.sanitizeRecord(allowance),
            });
          }
        }
      }
    }

    if (data.LEAVE_REQUESTS) {
      for (const req of data.LEAVE_REQUESTS) {
        ops.push({
          type: 'set',
          ref: doc(db, 'staff', req.staffId, 'leave', req.id),
          data: this.sanitizeRecord(req),
        });
      }
    }

    ops.push({
      type: 'set',
      ref: doc(db, 'configurations', 'master'),
      data: { lastUpdated: new Date().toISOString() },
    });

    const configCollections: Array<{ key: string; list?: Array<{ id: string }> }> = [
      { key: 'sectors', list: data.SECTORS },
      { key: 'regions', list: data.REGIONS },
      { key: 'offices', list: data.OFFICES },
      { key: 'teams', list: data.TEAMS },
      { key: 'permissions', list: data.PERMISSIONS },
      { key: 'roles', list: data.ROLES },
    ];

    for (const config of configCollections) {
      if (!config.list) continue;
      for (const item of config.list) {
        ops.push({
          type: 'set',
          ref: doc(db, 'configurations', 'master', config.key, item.id),
          data: this.sanitizeRecord(item),
        });
      }
    }

    for (const field of data.CUSTOM_FIELDS ?? []) {
      ops.push({
        type: 'set',
        ref: this.customFieldRef(field.id),
        data: this.sanitizeRecord(field),
      });
    }

    for (const [key, items] of Object.entries(data.CONFIG_LISTS ?? {})) {
      if (isCustomFieldKey(key)) continue;
      for (const item of items ?? []) {
        ops.push({
          type: 'set',
          ref: doc(db, 'configurations', 'master', key, item.id),
          data: this.sanitizeRecord(item),
        });
      }
    }

    if (data.QUOTES) {
      for (const quote of data.QUOTES) {
        ops.push({
          type: 'set',
          ref: doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId),
          data: { id: quote.quoteGroupId, projectId: quote.projectId },
          merge: true,
        });
        ops.push({
          type: 'set',
          ref: doc(
            db,
            'projects',
            quote.projectId,
            'quotes',
            quote.quoteGroupId,
            'versions',
            quote.id,
          ),
          data: this.sanitizeRecord(quote),
        });
      }
    }

    if (data.PROJECT_EXPENSES) {
      for (const expense of data.PROJECT_EXPENSES) {
        ops.push({
          type: 'set',
          ref: doc(db, 'projects', expense.projectId, 'expenses', expense.id),
          data: this.sanitizeRecord(expense),
        });
      }
    }

    if (data.STAFF_HISTORY) {
      for (const historyItem of data.STAFF_HISTORY) {
        ops.push({
          type: 'set',
          ref: doc(db, 'staff', historyItem.staffId, 'history', historyItem.id),
          data: this.sanitizeRecord(historyItem),
        });
      }
    }

    if (data.STAFF_HISTORY_MAP) {
      for (const [staffId, records] of Object.entries(data.STAFF_HISTORY_MAP)) {
        for (const historyItem of records) {
          ops.push({
            type: 'set',
            ref: doc(db, 'staff', staffId, 'history', historyItem.id),
            data: this.sanitizeRecord(historyItem),
          });
        }
      }
    }

    await this.handleCommand(this.commitChunkedOps(ops), 'seed', 'database');
  }
}
