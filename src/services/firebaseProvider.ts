
import { collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc, query, where, Timestamp, writeBatch, collectionGroup } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage } from '../lib/firebase';
import { IDataProvider, StaffFinancialConfig } from './types';
import { 
  Client, Project, Staff, StaffHistory, Allocation, LeaveRequest, 
  Quote, StaffRole, Team, Sector, Timesheet, ProjectStatus, Engagement, ProjectExpense, QuoteTemplate, Region, Office, HardwareItem, Permission, LeaveAllowance
} from '../types';

export class FirebaseDataProvider implements IDataProvider {
  constructor() {}

  async wipeDatabase(): Promise<void> {
    const rootCollections = [
        'clients', 'engagements', 'staff', 'projects', 
        'allocations', 'quoteTemplates', 'timesheets',
        'projectExpenses', 'hardware', 'roles', 'sectors',
        'regions', 'offices', 'teams', 'permissions',
        'rateCard', 'leave', 'rate_card'
    ];
    
    // Config sub-collections (new structure)
    const configSubCollections = ['sectors', 'regions', 'offices', 'teams', 'permissions', 'roles'];

    // Also need to wipe nested collections like projects/{id}/quotes, projects/{id}/quoteGroups/{id}/versions and projects/{id}/expenses
    // Since we don't have a list of all project IDs easily without fetching, 
    // we'll rely on the fact that we're wiping the projects collection.
    // However, sub-collections in Firestore PERSIST even if parent doc is deleted.
    // So we use collectionGroup for deep wipe.
    const deepCollections = ['quotes', 'versions', 'expenses', 'history', 'leaveAllowances', 'leave', 'allowances'];

    // 1. Wipe root collections
    for (const collName of rootCollections) {
        try {
            const collRef = collection(db, collName);
            const snapshot = await getDocs(collRef);
            if (snapshot.empty) continue;
            
            const batch = writeBatch(db);
            snapshot.docs.forEach((doc) => batch.delete(doc.ref));
            await batch.commit();
            console.log(`Wiped root collection: ${collName}`);
        } catch (e) {
            console.warn(`Failed to wipe root collection ${collName}:`, e);
        }
    }

    // 2. Wipe configuration sub-collections
    for (const subColl of configSubCollections) {
        try {
            const collRef = collection(db, 'configurations', 'master', subColl);
            const snapshot = await getDocs(collRef);
            if (snapshot.empty) continue;

            const batch = writeBatch(db);
            snapshot.docs.forEach((doc) => batch.delete(doc.ref));
            await batch.commit();
            console.log(`Wiped config sub-collection: ${subColl}`);
        } catch (e) {
            console.warn(`Failed to wipe config sub-collection ${subColl}:`, e);
        }
    }

    // 3. Wipe any remaining nested data using collectionGroup
    for (const collName of deepCollections) {
        try {
            const snapshot = await getDocs(collectionGroup(db, collName));
            if (snapshot.empty) continue;

            const batch = writeBatch(db);
            snapshot.docs.forEach((doc) => batch.delete(doc.ref));
            await batch.commit();
            console.log(`Deep wiped collection group: ${collName}`);
        } catch (e) {
            console.warn(`Failed to deep wipe collection group ${collName}:`, e);
        }
    }
  }

  private async handleCommand<T>(promise: Promise<T>, operation: string, path: string | null = null): Promise<T> {
    try {
      return await promise;
    } catch (error: any) {
      console.error(`Firestore error during ${operation}:`, error);
      const user = auth.currentUser;
      const errorInfo = {
        error: error.message,
        operationType: operation,
        path: path,
        authInfo: {
          userId: user?.uid || 'anonymous',
          email: user?.email || '',
          emailVerified: user?.emailVerified || false,
          isAnonymous: user?.isAnonymous ?? true,
          providerInfo: user?.providerData.map(p => ({
            providerId: p.providerId,
            displayName: p.displayName || '',
            email: p.email || ''
          })) || []
        }
      };
      throw new Error(JSON.stringify(errorInfo));
    }
  }

  private sanitize(obj: any): any {
    if (obj === undefined) return null;
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) {
      return obj.map(item => this.sanitize(item));
    }
    const sanitized = { ...obj };
    Object.keys(sanitized).forEach(key => {
      sanitized[key] = this.sanitize(sanitized[key]);
    });
    return sanitized;
  }

  // --- Clients ---
  async getClients(): Promise<Client[]> {
    return this.handleCommand(
        getDocs(collection(db, 'clients')).then(s => s.docs.map(d => d.data() as Client)),
        'list', 'clients'
    );
  }

  async getClientById(id: string): Promise<Client | undefined> {
    return this.handleCommand(
        getDoc(doc(db, 'clients', id)).then(d => d.exists() ? d.data() as Client : undefined),
        'get', `clients/${id}`
    );
  }

  async addClient(client: Client): Promise<Client> {
    const sanitized = this.sanitize(client);
    await this.handleCommand(setDoc(doc(db, 'clients', client.id), sanitized), 'create', `clients/${client.id}`);
    return client;
  }

  async updateClient(client: Client): Promise<Client> {
    const sanitized = this.sanitize(client);
    await this.handleCommand(updateDoc(doc(db, 'clients', client.id), sanitized), 'update', `clients/${client.id}`);
    return client;
  }

  // --- Engagements ---
  async getEngagementsByClient(clientId: string): Promise<Engagement[]> {
    return this.handleCommand(
        getDocs(query(collection(db, 'engagements'), where('clientId', '==', clientId)))
            .then(s => s.docs.map(d => d.data() as Engagement)),
        'list', 'engagements'
    );
  }

  async getAllEngagements(): Promise<Engagement[]> {
    return this.handleCommand(
        getDocs(collection(db, 'engagements')).then(s => s.docs.map(d => d.data() as Engagement)),
        'list', 'engagements'
    );
  }

  async addEngagement(engagement: Engagement): Promise<Engagement> {
    const sanitized = this.sanitize(engagement);
    await this.handleCommand(setDoc(doc(db, 'engagements', engagement.id), sanitized), 'create', `engagements/${engagement.id}`);
    return engagement;
  }

  // --- Projects ---
  async getProjects(): Promise<Project[]> {
    return this.handleCommand(
        getDocs(collection(db, 'projects')).then(s => s.docs.map(d => d.data() as Project)),
        'list', 'projects'
    );
  }

  async getProjectsByClient(clientId: string): Promise<Project[]> {
    return this.handleCommand(
        getDocs(query(collection(db, 'projects'), where('clientId', '==', clientId)))
            .then(s => s.docs.map(d => d.data() as Project)),
        'list', 'projects'
    );
  }

  async getProjectById(id: string): Promise<Project | undefined> {
    return this.handleCommand(
        getDoc(doc(db, 'projects', id)).then(d => d.exists() ? d.data() as Project : undefined),
        'get', `projects/${id}`
    );
  }

  async addProject(project: Project): Promise<Project> {
    const sanitized = this.sanitize(project);
    await this.handleCommand(setDoc(doc(db, 'projects', project.id), sanitized), 'create', `projects/${project.id}`);
    return project;
  }

  async updateProject(project: Project): Promise<Project> {
    const sanitized = this.sanitize(project);
    await this.handleCommand(updateDoc(doc(db, 'projects', project.id), sanitized as any), 'update', `projects/${project.id}`);
    return project;
  }

  async updateProjectStatus(id: string, status: ProjectStatus): Promise<Project | undefined> {
    await this.handleCommand(updateDoc(doc(db, 'projects', id), { status }), 'update', `projects/${id}`);
    return this.getProjectById(id);
  }

  // --- Project Expenses ---
  async getProjectExpenses(projectId: string): Promise<ProjectExpense[]> {
    return this.handleCommand(
        getDocs(collection(db, 'projects', projectId, 'expenses'))
            .then(s => s.docs.map(d => d.data() as ProjectExpense)),
        'list', `projects/${projectId}/expenses`
    );
  }

  async addProjectExpense(expense: ProjectExpense): Promise<ProjectExpense> {
    const sanitized = this.sanitize(expense);
    if (!expense.projectId) throw new Error("Expense must have a projectId");
    await this.handleCommand(setDoc(doc(db, 'projects', expense.projectId, 'expenses', expense.id), sanitized), 'create', `projects/${expense.projectId}/expenses/${expense.id}`);
    return expense;
  }

  async deleteProjectExpense(projectId: string, id: string): Promise<void> {
    await this.handleCommand(deleteDoc(doc(db, 'projects', projectId, 'expenses', id)), 'delete', `projects/${projectId}/expenses/${id}`);
  }

  async calculateProjectBurnRate(projectId: string): Promise<{ totalHours: number; totalCost: number }> {
     // 1. Get Project settings for Uplift
     const project = await this.getProjectById(projectId);
     if (!project) return { totalHours: 0, totalCost: 0 };
     const uplift = project.defaultUpliftMultiplier || 1.6;

     // 2. Get Productive Allocations for this project
     const allAllocations = await this.getAllocationsByProject(projectId);
     const productiveAllocations = allAllocations.filter(a => a.billableType === 'Productive');
     
     let totalCost = 0;
     let totalHours = 0;

     for (const alloc of productiveAllocations) {
       const config = await this.getStaffConfigForDate(alloc.staffId, alloc.startDate);
       const internalHourlyRate = config ? config.hourlyRate : 0;
       
       const allocationValue = alloc.hours * (internalHourlyRate * uplift);

       totalCost += allocationValue;
       totalHours += alloc.hours;
     }

     return { totalHours, totalCost };
  }

  // --- Staff ---
  async getStaff(): Promise<Staff[]> {
    return this.handleCommand(
        getDocs(collection(db, 'staff')).then(s => s.docs.map(d => d.data() as Staff)),
        'list', 'staff'
    );
  }

  async getStaffHistory(staffId: string): Promise<StaffHistory[]> {
    if (staffId === 'all') {
        return this.handleCommand(
            getDocs(collectionGroup(db, 'history')).then(s => s.docs.map(d => d.data() as StaffHistory)),
            'list', 'staffHistory (collectionGroup)'
        );
    }
    return this.handleCommand(
        getDocs(collection(db, 'staff', staffId, 'history')).then(s => s.docs.map(d => d.data() as StaffHistory)),
        'list', `staff/${staffId}/history`
    );
  }

  async getStaffConfigForDate(staffId: string, date: string): Promise<StaffHistory | undefined> {
    const history = await this.getStaffHistory(staffId);
    // Merge all history records up to the target date
    const applicable = history.filter(h => h.effectiveDate <= date)
                              .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
    
    if (applicable.length === 0) return undefined;

    return applicable.reduce((acc, curr) => ({
        ...acc,
        ...curr
    }), {} as StaffHistory);
  }
  
  async getTeams(): Promise<Team[]> {
    return this.handleCommand(
        getDocs(collection(db, 'configurations', 'master', 'teams')).then(s => s.docs.map(d => d.data() as Team)),
        'list', 'configurations/master/teams'
    );
  }

  async getLeaveRequests(): Promise<LeaveRequest[]> {
    return this.handleCommand(
        getDocs(collectionGroup(db, 'leave')).then(s => s.docs.map(d => d.data() as LeaveRequest)),
        'list', 'leave (collectionGroup)'
    );
  }

  async getStaffAllowances(staffId?: string): Promise<LeaveAllowance[]> {
    if (staffId) {
        return this.handleCommand(
            getDocs(collection(db, 'staff', staffId, 'leaveAllowances')).then(s => s.docs.map(d => d.data() as LeaveAllowance)),
            'list', `staff/${staffId}/leaveAllowances`
        );
    }
    const snapshot = await this.handleCommand(getDocs(collectionGroup(db, 'leaveAllowances')), 'list', 'leaveAllowances (collectionGroup)');
    return snapshot.docs.map(d => ({
        ...d.data(),
        staffId: d.ref.parent.parent?.id
    })) as any;
  }

  async updateStaffAllowance(staffId: string, allowance: LeaveAllowance): Promise<void> {
    const sanitized = this.sanitize(allowance);
    await this.handleCommand(
        setDoc(doc(db, 'staff', staffId, 'leaveAllowances', allowance.year.toString()), sanitized),
        'update', `staff/${staffId}/leaveAllowances/${allowance.year}`
    );
  }

  async addLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    const sanitized = this.sanitize(req);
    await this.handleCommand(setDoc(doc(db, 'staff', req.staffId, 'leave', req.id), sanitized), 'create', `staff/${req.staffId}/leave/${req.id}`);
    await this.updateStaffLeaveStats(req.staffId);
    return req;
  }

  async updateLeaveRequest(req: LeaveRequest): Promise<LeaveRequest> {
    const sanitized = this.sanitize(req);
    await this.handleCommand(updateDoc(doc(db, 'staff', req.staffId, 'leave', req.id), sanitized as any), 'update', `staff/${req.staffId}/leave/${req.id}`);
    await this.updateStaffLeaveStats(req.staffId);
    return req;
  }

  async deleteLeaveRequest(id: string): Promise<void> {
    // We need the staffId to delete from subcollection. 
    // Since IDataProvider doesn't take staffId, we find it via collection group first or assume we have it.
    // Better: update IDataProvider to take staffId if possible, but for now we search.
    const snapshot = await getDocs(query(collectionGroup(db, 'leave'), where('id', '==', id)));
    if (!snapshot.empty) {
        const docRef = snapshot.docs[0].ref;
        const staffId = docRef.parent.parent?.id;
        await this.handleCommand(deleteDoc(docRef), 'delete', docRef.path);
        if (staffId) await this.updateStaffLeaveStats(staffId);
    }
  }

  private async updateStaffLeaveStats(staffId: string): Promise<void> {
    const leaveSnapshot = await getDocs(collection(db, 'staff', staffId, 'leave'));
    const leaves = leaveSnapshot.docs.map(d => d.data() as LeaveRequest);
    
    // Fetch allowance for current year from sub-collection
    const currentYear = new Date().getFullYear();
    const annualLeaves = leaves.filter(l => l.leaveType === 'Annual' && new Date(l.startDate).getFullYear() === currentYear);
    
    const taken = annualLeaves.filter(l => l.status === 'Approved').reduce((acc, curr) => acc + curr.totalHours, 0);
    const pending = annualLeaves.filter(l => l.status === 'Pending').reduce((acc, curr) => acc + curr.totalHours, 0);
    
    const allowanceDoc = await getDoc(doc(db, 'staff', staffId, 'leaveAllowances', currentYear.toString()));
    const allowance = allowanceDoc.exists() ? allowanceDoc.data() : null;
    const totalAllowance = allowance ? (allowance.base + allowance.brought - allowance.sold) : 0;
    
    const remaining = totalAllowance - taken;
    
    const sortedLeaves = [...leaves].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());

    await updateDoc(doc(db, 'staff', staffId), {
        leaveStats: { taken, pending, remaining },
        leaveRequests: sortedLeaves
    });
  }

  // --- Admin ---
  async addTeam(team: Team): Promise<Team> {
    const sanitized = this.sanitize(team);
    await this.handleCommand(setDoc(doc(db, 'configurations', 'master', 'teams', team.id), sanitized), 'create', `configurations/master/teams/${team.id}`);
    return team;
  }

  async updateTeam(team: Team): Promise<Team> {
    const sanitized = this.sanitize(team);
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'teams', team.id), sanitized as any), 'update', `configurations/master/teams/${team.id}`);
    return team;
  }

  async deleteTeam(id: string): Promise<void> {
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'teams', id), { archived: true }), 'update', `configurations/master/teams/${id}`);
  }

  async addStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> {
    const { leaveAllowances, ...staffData } = staff;
    const sanitized = this.sanitize(staffData);
    await this.handleCommand(setDoc(doc(db, 'staff', staff.id), sanitized), 'create', `staff/${staff.id}`);
    
    if (leaveAllowances) {
        for (const allowance of leaveAllowances) {
            await this.updateStaffAllowance(staff.id, allowance);
        }
    }
    
    // Initial history record contains full baseline
    const historyId = `hist_${Date.now()}`;
    const history: StaffHistory = {
      id: historyId,
      staffId: staff.id,
      effectiveDate: staff.startDate,
      hourlyRate: config.hourlyRate,
      weeklyCapacity: config.weeklyCapacity,
      targetUtilization: config.targetUtilization
    };
    await this.handleCommand(setDoc(doc(db, 'staff', staff.id, 'history', historyId), this.sanitize(history)), 'create', `staff/${staff.id}/history/${historyId}`);
    return staff;
  }

  async updateStaff(staff: Staff, config: StaffFinancialConfig): Promise<Staff> {
    const { leaveAllowances, ...staffData } = staff;
    const sanitized = this.sanitize(staffData);
    await this.handleCommand(updateDoc(doc(db, 'staff', staff.id), sanitized as any), 'update', `staff/${staff.id}`);
    
    if (leaveAllowances) {
        for (const allowance of leaveAllowances) {
            await this.updateStaffAllowance(staff.id, allowance);
        }
    }
    
    // Delta History Optimization: Only store fields that changed
    const current = await this.getStaffConfigForDate(staff.id, new Date().toISOString().split('T')[0]);
    
    const delta: Partial<StaffHistory> = {};
    if (!current || current.hourlyRate !== config.hourlyRate) delta.hourlyRate = config.hourlyRate;
    if (!current || current.weeklyCapacity !== config.weeklyCapacity) delta.weeklyCapacity = config.weeklyCapacity;
    if (!current || current.targetUtilization !== config.targetUtilization) delta.targetUtilization = config.targetUtilization;

    if (Object.keys(delta).length > 0) {
        const today = new Date().toISOString().split('T')[0];
        
        // Check if we already have a record for today to avoid multiple entries
        const history = await this.getStaffHistory(staff.id);
        const existingToday = history.find(h => h.effectiveDate === today);

        if (existingToday) {
            await this.handleCommand(updateDoc(doc(db, 'staff', staff.id, 'history', existingToday.id), this.sanitize(delta)), 'update', `staff/${staff.id}/history/${existingToday.id}`);
        } else {
            const historyId = `hist_${Date.now()}`;
            const historyObj: StaffHistory = {
                id: historyId,
                staffId: staff.id,
                effectiveDate: today,
                ...delta
            };
            await this.handleCommand(setDoc(doc(db, 'staff', staff.id, 'history', historyId), this.sanitize(historyObj)), 'create', `staff/${staff.id}/history/${historyId}`);
        }
    }
    return staff;
  }

  async updateStaffProfile(staffId: string, updates: Partial<Staff>): Promise<void> {
    const sanitized = this.sanitize(updates);
    await this.handleCommand(updateDoc(doc(db, 'staff', staffId), sanitized as any), 'update', `staff/${staffId}`);
  }

  async updateUidMapping(uid: string, staffId: string): Promise<void> {
    await this.handleCommand(setDoc(doc(db, 'uid_to_staff', uid), { staffId }), 'create', `uid_to_staff/${uid}`);
  }

  async deleteStaff(id: string): Promise<void> {
    // Note: User mentioned we should prompt for EndDate when archiving staff.
    // However, the interface only takes ID. We'll set archived: true.
    // The UI handles Setting the endDate via updateStaff before calling "delete" if needed, 
    // or we can just archive it here.
    await this.handleCommand(updateDoc(doc(db, 'staff', id), { archived: true }), 'update', `staff/${id}`);
  }

  // --- Locations ---
  async getRegions(): Promise<Region[]> {
    return this.handleCommand(
        getDocs(collection(db, 'configurations', 'master', 'regions')).then(s => s.docs.map(d => d.data() as Region)),
        'list', 'configurations/master/regions'
    );
  }

  async addRegion(region: Region): Promise<Region> {
    const sanitized = this.sanitize(region);
    await this.handleCommand(setDoc(doc(db, 'configurations', 'master', 'regions', region.id), sanitized), 'create', `configurations/master/regions/${region.id}`);
    return region;
  }

  async updateRegion(region: Region): Promise<Region> {
    const sanitized = this.sanitize(region);
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'regions', region.id), sanitized as any), 'update', `configurations/master/regions/${region.id}`);
    return region;
  }

  async deleteRegion(id: string): Promise<void> {
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'regions', id), { archived: true }), 'update', `configurations/master/regions/${id}`);
  }

  async getOffices(): Promise<Office[]> {
    return this.handleCommand(
        getDocs(collection(db, 'configurations', 'master', 'offices')).then(s => s.docs.map(d => d.data() as Office)),
        'list', 'configurations/master/offices'
    );
  }

  async addOffice(office: Office): Promise<Office> {
    const sanitized = this.sanitize(office);
    await this.handleCommand(setDoc(doc(db, 'configurations', 'master', 'offices', office.id), sanitized), 'create', `configurations/master/offices/${office.id}`);
    return office;
  }

  async updateOffice(office: Office): Promise<Office> {
    const sanitized = this.sanitize(office);
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'offices', office.id), sanitized as any), 'update', `configurations/master/offices/${office.id}`);
    return office;
  }

  async deleteOffice(id: string): Promise<void> {
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'offices', id), { archived: true }), 'update', `configurations/master/offices/${id}`);
  }

  // --- Hardware ---
  async getHardware(): Promise<HardwareItem[]> {
    return this.handleCommand(
        getDocs(collection(db, 'hardware')).then(s => s.docs.map(d => d.data() as HardwareItem)),
        'list', 'hardware'
    );
  }

  async addHardware(item: HardwareItem): Promise<HardwareItem> {
    const sanitized = this.sanitize(item);
    await this.handleCommand(setDoc(doc(db, 'hardware', item.id), sanitized), 'create', `hardware/${item.id}`);
    return item;
  }

  async updateHardware(item: HardwareItem): Promise<HardwareItem> {
    const sanitized = this.sanitize(item);
    await this.handleCommand(updateDoc(doc(db, 'hardware', item.id), sanitized as any), 'update', `hardware/${item.id}`);
    return item;
  }

  async deleteHardware(id: string): Promise<void> {
    await this.handleCommand(updateDoc(doc(db, 'hardware', id), { archived: true }), 'update', `hardware/${id}`);
  }

  // --- Allocations ---
  async getAllocations(): Promise<Allocation[]> {
    return this.handleCommand(
        getDocs(collection(db, 'allocations')).then(s => s.docs.map(d => d.data() as Allocation)),
        'list', 'allocations'
    );
  }

  async getAllocationsByProject(projectId: string): Promise<Allocation[]> {
    return this.handleCommand(
        getDocs(query(collection(db, 'allocations'), where('projectId', '==', projectId)))
            .then(s => s.docs.map(d => d.data() as Allocation)),
        'list', 'allocations'
    );
  }

  async addAllocation(alloc: Allocation): Promise<Allocation> {
    const sanitized = this.sanitize(alloc);
    await this.handleCommand(setDoc(doc(db, 'allocations', alloc.id), sanitized), 'create', `allocations/${alloc.id}`);
    return alloc;
  }

  async updateAllocation(alloc: Allocation): Promise<Allocation> {
    const sanitized = this.sanitize(alloc);
    await this.handleCommand(updateDoc(doc(db, 'allocations', alloc.id), sanitized as any), 'update', `allocations/${alloc.id}`);
    return alloc;
  }

  async deleteAllocation(id: string): Promise<void> {
    await this.handleCommand(deleteDoc(doc(db, 'allocations', id)), 'delete', `allocations/${id}`);
  }

  // --- Timesheets ---
  async getTimesheets(): Promise<Timesheet[]> {
    return this.handleCommand(
        getDocs(collection(db, 'timesheets')).then(s => s.docs.map(d => d.data() as Timesheet)),
        'list', 'timesheets'
    );
  }

  // --- Misc ---
  async getSectors(): Promise<Sector[]> {
    return this.handleCommand(
        getDocs(collection(db, 'configurations', 'master', 'sectors')).then(s => s.docs.map(d => d.data() as Sector)),
        'list', 'configurations/master/sectors'
    );
  }

  async addSector(sector: Sector): Promise<Sector> {
    const sanitized = this.sanitize(sector);
    await this.handleCommand(setDoc(doc(db, 'configurations', 'master', 'sectors', sector.id), sanitized), 'create', `configurations/master/sectors/${sector.id}`);
    return sector;
  }

  async updateSector(sector: Sector): Promise<Sector> {
    const sanitized = this.sanitize(sector);
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'sectors', sector.id), sanitized as any), 'update', `configurations/master/sectors/${sector.id}`);
    return sector;
  }

  async deleteSector(id: string): Promise<void> {
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'sectors', id), { archived: true }), 'update', `configurations/master/sectors/${id}`);
  }

  async getQuotesByProject(projectId: string): Promise<Quote[]> {
    const qBase = collectionGroup(db, 'versions');
    const qFinal = projectId === 'all' ? qBase : query(qBase, where('projectId', '==', projectId));
    
    return this.handleCommand(
        getDocs(qFinal)
            .then(s => s.docs.map(d => d.data() as Quote)),
        'list', `quotes (collectionGroup for ${projectId})`
    );
  }

  async getQuoteById(id: string): Promise<Quote | undefined> {
    return this.handleCommand(
        getDocs(query(collectionGroup(db, 'versions'), where('id', '==', id)))
            .then(s => s.docs.length > 0 ? (s.docs[0].data() as Quote) : undefined),
        'get', `quotes/${id} (collectionGroup)`
    );
  }

  async addQuote(quote: Quote): Promise<Quote> {
    const sanitized = this.sanitize(quote);
    if (!quote.projectId) throw new Error("Quote must have a projectId to be saved.");
    if (!quote.quoteGroupId) throw new Error("Quote must have a quoteGroupId to be saved.");
    
    // Create the group document if it doesn't exist (metadata can be added here if needed)
    await setDoc(doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId), { id: quote.quoteGroupId, projectId: quote.projectId }, { merge: true });
    
    await this.handleCommand(setDoc(doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId, 'versions', quote.id), sanitized), 'create', `projects/${quote.projectId}/quotes/${quote.quoteGroupId}/versions/${quote.id}`);
    return quote;
  }

  async updateQuote(quote: Quote): Promise<Quote> {
    const sanitized = this.sanitize(quote);
    if (!quote.projectId) throw new Error("Quote must have a projectId to be updated.");
    if (!quote.quoteGroupId) throw new Error("Quote must have a quoteGroupId to be updated.");
    await this.handleCommand(updateDoc(doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId, 'versions', quote.id), sanitized as any), 'update', `projects/${quote.projectId}/quotes/${quote.quoteGroupId}/versions/${quote.id}`);
    return quote;
  }

  async getQuoteTemplates(): Promise<QuoteTemplate[]> {
    return this.handleCommand(
        getDocs(collection(db, 'quoteTemplates')).then(s => s.docs.map(d => d.data() as QuoteTemplate)),
        'list', 'quoteTemplates'
    );
  }
  
  async getRoles(date: string): Promise<StaffRole[]> {
    return this.handleCommand(
        getDocs(collection(db, 'configurations', 'master', 'roles')).then(s => s.docs.map(d => d.data() as StaffRole)),
        'list', 'configurations/master/roles'
    );
  }

  async addRole(item: StaffRole): Promise<StaffRole> {
    const sanitized = this.sanitize(item);
    await this.handleCommand(setDoc(doc(db, 'configurations', 'master', 'roles', item.id), sanitized), 'create', `configurations/master/roles/${item.id}`);
    return item;
  }

  async updateRole(item: StaffRole): Promise<StaffRole> {
    const sanitized = this.sanitize(item);
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'roles', item.id), sanitized as any), 'update', `configurations/master/roles/${item.id}`);
    return item;
  }

  async deleteRole(id: string): Promise<void> {
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'roles', id), { archived: true }), 'update', `configurations/master/roles/${id}`);
  }

  // --- Permissions ---
  async getPermissions(): Promise<Permission[]> {
    return this.handleCommand(
        getDocs(collection(db, 'configurations', 'master', 'permissions')).then(s => s.docs.map(d => d.data() as Permission)),
        'list', 'configurations/master/permissions'
    );
  }

  async addPermission(permission: Permission): Promise<Permission> {
    const sanitized = this.sanitize(permission);
    await this.handleCommand(setDoc(doc(db, 'configurations', 'master', 'permissions', permission.id), sanitized), 'create', `configurations/master/permissions/${permission.id}`);
    return permission;
  }

  async updatePermission(permission: Permission): Promise<Permission> {
    const sanitized = this.sanitize(permission);
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'permissions', permission.id), sanitized as any), 'update', `configurations/master/permissions/${permission.id}`);
    return permission;
  }

  async deletePermission(id: string): Promise<void> {
    await this.handleCommand(updateDoc(doc(db, 'configurations', 'master', 'permissions', id), { archived: true }), 'update', `configurations/master/permissions/${id}`);
  }

  async uploadProfilePicture(staffId: string, file: File): Promise<string> {
    const fileRef = ref(storage, `profile_pictures/${staffId}_${Date.now()}`);
    await this.handleCommand(uploadBytes(fileRef, file), 'write', fileRef.fullPath);
    const downloadUrl = await getDownloadURL(fileRef);
    
    // Update staff document with new avatar URL
    await this.handleCommand(updateDoc(doc(db, 'staff', staffId), { avatarUrl: downloadUrl }), 'update', `staff/${staffId}`);
    
    return downloadUrl;
  }

    async seedDatabase(data: any): Promise<void> {
    const collections = [
        { key: 'clients', list: data.CLIENTS },
        { key: 'engagements', list: data.ENGAGEMENTS },
        { key: 'staff', list: data.STAFF },
        { key: 'projects', list: data.PROJECTS },
        { key: 'allocations', list: data.ALLOCATIONS },
        { key: 'quoteTemplates', list: data.QUOTE_TEMPLATES },
        { key: 'timesheets', list: data.TIMESHEETS }
    ];

    for (const coll of collections) {
        if (!coll.list) continue;
        for (const item of coll.list) {
            let dataToSave = item;
            if (coll.key === 'staff') {
                const { leaveAllowances, ...rest } = item;
                dataToSave = rest;
                
                if (leaveAllowances) {
                    for (const allowance of leaveAllowances) {
                        await this.updateStaffAllowance(item.id, allowance);
                    }
                }
            }
            await this.handleCommand(setDoc(doc(db, coll.key, item.id), dataToSave), 'create', `${coll.key}/${item.id}`);
        }
    }

    // Seed leave requests into staff sub-collections
    if (data.LEAVE_REQUESTS) {
        for (const req of data.LEAVE_REQUESTS) {
            await this.handleCommand(setDoc(doc(db, 'staff', req.staffId, 'leave', req.id), req), 'create', `staff/${req.staffId}/leave/${req.id}`);
        }
    }
    
    // Seed nested configurations
    await this.handleCommand(setDoc(doc(db, 'configurations', 'master'), { lastUpdated: new Date().toISOString() }), 'create', 'configurations/master');
    const configs = [
        { key: 'sectors', list: data.SECTORS },
        { key: 'regions', list: data.REGIONS },
        { key: 'offices', list: data.OFFICES },
        { key: 'teams', list: data.TEAMS },
        { key: 'permissions', list: data.PERMISSIONS },
        { key: 'roles', list: data.ROLES }
    ];
    for (const config of configs) {
        if (!config.list) continue;
        for (const item of config.list) {
            await this.handleCommand(setDoc(doc(db, 'configurations', 'master', config.key, item.id), item), 'create', `configurations/master/${config.key}/${item.id}`);
        }
    }

    // Seed top-level Hardware
    if (data.HARDWARE) {
        for (const item of data.HARDWARE) {
            await this.handleCommand(setDoc(doc(db, 'hardware', item.id), item), 'create', `hardware/${item.id}`);
        }
    }
    
    // Seed quotes and expenses sub-collections
    if (data.QUOTES) {
        for (const quote of data.QUOTES) {
            // Seed hierarchically
            await this.handleCommand(setDoc(doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId), { id: quote.quoteGroupId, projectId: quote.projectId }, { merge: true }), 'create', `projects/${quote.projectId}/quotes/${quote.quoteGroupId}`);
            await this.handleCommand(setDoc(doc(db, 'projects', quote.projectId, 'quotes', quote.quoteGroupId, 'versions', quote.id), quote), 'create', `projects/${quote.projectId}/quotes/${quote.quoteGroupId}/versions/${quote.id}`);
        }
    }

    if (data.PROJECT_EXPENSES) {
        for (const expense of data.PROJECT_EXPENSES) {
            await this.handleCommand(setDoc(doc(db, 'projects', expense.projectId, 'expenses', expense.id), expense), 'create', `projects/${expense.projectId}/expenses/${expense.id}`);
        }
    }
    
    // Seed staff sub-collections (History and Allowances)
    if (data.STAFF_HISTORY) {
        for (const historyItem of data.STAFF_HISTORY) {
             await this.handleCommand(setDoc(doc(db, 'staff', historyItem.staffId, 'history', historyItem.id), historyItem), 'create', `staff/${historyItem.staffId}/history/${historyItem.id}`);
        }
    }
    
    if (data.STAFF_HISTORY_MAP) {
        for (const staffId in data.STAFF_HISTORY_MAP) {
            for (const historyItem of data.STAFF_HISTORY_MAP[staffId]) {
                await this.handleCommand(setDoc(doc(db, 'staff', staffId, 'history', historyItem.id), historyItem), 'create', `staff/${staffId}/history/${historyItem.id}`);
            }
        }
    }
  }
}
