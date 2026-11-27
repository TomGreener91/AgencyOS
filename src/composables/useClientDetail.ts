import { storeToRefs } from 'pinia';
import { computed, ref, watch, type Ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useStaffStore } from '@/stores/staff.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Client,
  ClientContact,
  Engagement,
  EngagementType,
  Project,
  Quote,
  Staff,
} from '@/types';
import { addDays, formatDateKey, getMonday, parseLocalDate } from '@/utils/date';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { calculateApprovedProjectBudget } from '@/utils/project';

export interface DistributionSlice {
  label: string;
  value: number;
  color: string;
}

export type ClientTimeFilter =
  'all' | 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'last_year';

export interface EditClientPayload {
  name: string;
  sectorId: string;
  status: 'Active' | 'Prospect';
  contactEmail: string;
  phone: string;
  website: string;
  headquarters: string;
  ownerIds: string[];
}

export interface CreateOpportunityPayload {
  name: string;
  description: string;
  startDate: string;
  dueDate: string;
  estimatedBudgetValue: number;
}

export interface ClientEngagementPayload {
  date: string;
  type: EngagementType;
  subject: string;
  selectedContactNames: string[];
  manualExternalNames: string;
  internalAttendeeIds: string[];
  notes: string;
  actionItems: string;
}

export interface ContactFormPayload {
  name: string;
  role: string;
  email: string;
  phone: string;
  isPrimary: boolean;
}

const ENGAGEMENTS_PER_PAGE = 5;

const sortEngagementsDesc = (list: Engagement[]): Engagement[] =>
  [...list].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

/**
 * Manages single-client profile, project KPIs, engagement timeline, and contact operations.
 */
export const useClientDetail = (clientId: Ref<string>) => {
  const authStore = useAuthStore();
  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { sectors } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);

  const client = ref<Client | null>(null);
  const projects = ref<Project[]>([]);
  const quotes = ref<Quote[]>([]);
  const engagements = ref<Engagement[]>([]);
  const loading = ref(true);
  const processing = ref(false);
  const timeFilter = ref<ClientTimeFilter>('all');
  const engagementPage = ref(1);

  let loadSequence = 0;

  const canEditCrm = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('crm', 'edit_client') ||
      authStore.hasAccess('crm', 'edit'),
  );

  const canManageContacts = computed(
    () => canEditCrm.value || authStore.hasAccess('crm', 'manage_contacts'),
  );

  const canAddEngagement = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('engagements', 'create') ||
      authStore.hasAccess('engagements', 'modify'),
  );

  const canAddProject = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'create_project') ||
      authStore.hasAccess('projects', 'edit'),
  );

  const loadData = async (id: string): Promise<void> => {
    if (!id) {
      client.value = null;
      loading.value = false;
      return;
    }

    const seq = ++loadSequence;
    loading.value = true;
    engagementPage.value = 1;

    try {
      const [loadedClient, clientProjects, clientEngagements, allQuotes] = await Promise.all([
        dataService.getClientById(id),
        dataService.getProjectsByClient(id),
        dataService.getEngagementsByClient(id),
        dataService.getQuotesByProject('all'),
        configStore.ensureLoaded(),
        staffStore.loadStaffDirectory(false),
      ]);

      if (seq !== loadSequence) return;

      client.value = loadedClient ?? null;
      projects.value = clientProjects;
      engagements.value = sortEngagementsDesc(clientEngagements);
      const projectIds = new Set(clientProjects.map((p) => p.id));
      quotes.value = allQuotes.filter((q) => projectIds.has(q.projectId));
    } catch (err: unknown) {
      if (seq !== loadSequence) return;
      logger.error('Failed to load client details:', err);
      toastStore.error('Unable to load client details.');
    } finally {
      if (seq === loadSequence) {
        loading.value = false;
      }
    }
  };

  watch(
    clientId,
    (id) => {
      void loadData(id);
    },
    { immediate: true },
  );

  const sectorLookup = computed(() => new Map(sectors.value.map((s) => [s.id, s])));
  const staffLookup = computed(() => new Map(staffList.value.map((s) => [s.id, s])));

  const activeSectors = computed(() =>
    sectors.value.filter((s) => !s.archived || s.id === client.value?.sectorId),
  );

  const activeStaff = computed(() =>
    staffList.value.filter((s) => !s.archived).sort((a, b) => a.fullName.localeCompare(b.fullName)),
  );

  const activeContacts = computed(() => (client.value?.contacts ?? []).filter((c) => !c.archived));

  const primaryContact = computed(
    () => activeContacts.value.find((c) => c.isPrimary) ?? activeContacts.value[0] ?? null,
  );

  const clientOwners = computed<Staff[]>(() => {
    const ownerIds = client.value?.ownerIds ?? [];
    return ownerIds
      .map((id) => staffLookup.value.get(id))
      .filter((member): member is Staff => Boolean(member));
  });

  const latestEngagement = computed(() => engagements.value[0] ?? null);

  const getDateRange = (filter: ClientTimeFilter): { start: Date; end: Date } | null => {
    if (filter === 'all') return null;
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();

    switch (filter) {
      case 'this_week': {
        const start = getMonday(now);
        const end = addDays(start, 6);
        end.setHours(23, 59, 59, 999);
        return { start, end };
      }
      case 'this_month': {
        return {
          start: new Date(y, m, 1, 0, 0, 0, 0),
          end: new Date(y, m + 1, 0, 23, 59, 59, 999),
        };
      }
      case 'last_month': {
        return {
          start: new Date(y, m - 1, 1, 0, 0, 0, 0),
          end: new Date(y, m, 0, 23, 59, 59, 999),
        };
      }
      case 'this_year': {
        return {
          start: new Date(y, 0, 1, 0, 0, 0, 0),
          end: new Date(y, 11, 31, 23, 59, 59, 999),
        };
      }
      case 'last_year': {
        return {
          start: new Date(y - 1, 0, 1, 0, 0, 0, 0),
          end: new Date(y - 1, 11, 31, 23, 59, 59, 999),
        };
      }
    }
  };

  const filteredProjects = computed(() => {
    const range = getDateRange(timeFilter.value);
    if (!range) return projects.value;

    return projects.value.filter((project) => {
      const pStart = parseLocalDate(project.startDate);
      if (Number.isNaN(pStart.getTime())) return false;
      const pEndRaw = project.dueDate ? parseLocalDate(project.dueDate) : pStart;
      const pEnd = Number.isNaN(pEndRaw.getTime()) ? pStart : pEndRaw;
      pEnd.setHours(23, 59, 59, 999);
      return pStart <= range.end && pEnd >= range.start;
    });
  });

  const getProjectDisplayBudget = (project: Project): { value: number; isEstimated: boolean } => {
    const projectQuotes = quotes.value.filter((q) => q.projectId === project.id);
    const approved = calculateApprovedProjectBudget(projectQuotes);
    if (approved > 0) {
      return { value: approved, isEstimated: false };
    }
    return { value: project.estimatedBudgetValue ?? 0, isEstimated: true };
  };

  const kpis = computed(() => {
    const list = filteredProjects.value;
    const activeProjects = list.filter((p) => p.status === 'Active');
    const wonProjects = list.filter(
      (p) => p.status === 'Active' || (p.status === 'Closed' && p.closureType === 'Won'),
    );
    const lostProjects = list.filter((p) => p.status === 'Closed' && p.closureType === 'Lost');
    const upcomingProjects = list.filter((p) =>
      ['Lead', 'Quoting', 'With Client'].includes(p.status),
    );

    const sumApproved = (items: Project[]): number =>
      items.reduce((sum, proj) => {
        const projectQuotes = quotes.value.filter((q) => q.projectId === proj.id);
        return sum + calculateApprovedProjectBudget(projectQuotes);
      }, 0);

    const totalRevenue = sumApproved(wonProjects);
    const approvedPipelineValue = sumApproved(activeProjects);
    const estimatedUpcomingValue = upcomingProjects.reduce(
      (sum, proj) => sum + (proj.estimatedBudgetValue ?? 0),
      0,
    );

    const settledCount = wonProjects.length + lostProjects.length;
    const winRate = settledCount > 0 ? Math.round((wonProjects.length / settledCount) * 100) : 0;
    const avgProjectValue = wonProjects.length > 0 ? totalRevenue / wonProjects.length : 0;

    return {
      totalRevenue,
      winRate,
      approvedPipelineValue,
      estimatedUpcomingValue,
      avgProjectValue,
      activeCount: activeProjects.length,
      wonClosedCount: list.filter((p) => p.status === 'Closed' && p.closureType === 'Won').length,
      lostCount: lostProjects.length,
      pipelineCount: upcomingProjects.length,
    };
  });

  const distributionSlices = computed<DistributionSlice[]>(() => {
    const raw: DistributionSlice[] = [
      { label: 'Active', value: kpis.value.activeCount, color: '#22c55e' },
      { label: 'Won', value: kpis.value.wonClosedCount, color: '#64748b' },
      { label: 'Lost', value: kpis.value.lostCount, color: '#ef4444' },
      { label: 'Pipeline', value: kpis.value.pipelineCount, color: '#f59e0b' },
    ];
    return raw.filter((slice) => slice.value > 0);
  });

  const totalEngagementPages = computed(() =>
    Math.max(1, Math.ceil(engagements.value.length / ENGAGEMENTS_PER_PAGE)),
  );

  const paginatedEngagements = computed(() => {
    const start = (engagementPage.value - 1) * ENGAGEMENTS_PER_PAGE;
    return engagements.value.slice(start, start + ENGAGEMENTS_PER_PAGE);
  });

  /**
   * Saves updated client master details and internal owners.
   */
  const updateClientDetails = async (
    payload: EditClientPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canEditCrm.value || !client.value) {
      return { ok: false, error: 'You do not have permission to edit client details.' };
    }
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };

    const trimmedName = payload.name.trim();
    const trimmedEmail = payload.contactEmail.trim();
    if (!trimmedName || !trimmedEmail) {
      return { ok: false, error: 'Client name and contact email are required.' };
    }

    processing.value = true;
    try {
      const updated: Client = {
        ...client.value,
        name: trimmedName,
        sectorId: payload.sectorId,
        status: payload.status,
        contactEmail: trimmedEmail,
        phone: payload.phone.trim(),
        website: payload.website.trim(),
        headquarters: payload.headquarters.trim(),
        ownerIds: payload.ownerIds,
      };
      await dataService.updateClient(updated);
      client.value = updated;
      toastStore.success('Client details updated.');
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to update client:', err);
      return { ok: false, error: 'Unable to update client details.' };
    } finally {
      processing.value = false;
    }
  };

  /**
   * Creates a new Lead opportunity linked to the active client.
   */
  const createOpportunity = async (
    payload: CreateOpportunityPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canAddProject.value || !client.value) {
      return { ok: false, error: 'You do not have permission to create opportunities.' };
    }
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };

    const trimmedName = payload.name.trim();
    if (!trimmedName) {
      return { ok: false, error: 'Opportunity name is required.' };
    }
    if (!payload.startDate) {
      return { ok: false, error: 'Estimated start date is required.' };
    }

    processing.value = true;
    try {
      const budget = Number.isFinite(payload.estimatedBudgetValue)
        ? Math.max(0, payload.estimatedBudgetValue)
        : 0;

      const created: Project = {
        id: createEntityId('prj'),
        clientId: client.value.id,
        name: trimmedName,
        description: payload.description.trim(),
        status: 'Lead',
        startDate: payload.startDate,
        dueDate: payload.dueDate || '',
        estimatedBudgetValue: budget,
        defaultUpliftMultiplier: 1.6,
      };
      await dataService.addProject(created);
      projects.value = [created, ...projects.value];
      toastStore.success(`Created opportunity "${created.name}".`);
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to create opportunity:', err);
      return { ok: false, error: 'Unable to create opportunity.' };
    } finally {
      processing.value = false;
    }
  };

  /**
   * Logs a new engagement for the active client and keeps history sorted chronologically.
   */
  const logEngagement = async (
    payload: ClientEngagementPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canAddEngagement.value || !client.value) {
      return { ok: false, error: 'You do not have permission to log engagements.' };
    }
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };

    if (!payload.date || !payload.subject.trim() || !payload.notes.trim()) {
      return { ok: false, error: 'Date, subject, and meeting notes are required.' };
    }

    processing.value = true;
    try {
      const manualNames = payload.manualExternalNames
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);

      const externalAttendeeNames = Array.from(
        new Set([...payload.selectedContactNames, ...manualNames]),
      );

      const created: Engagement = {
        id: createEntityId('eng'),
        clientId: client.value.id,
        date: payload.date,
        type: payload.type,
        subject: payload.subject.trim(),
        notes: payload.notes.trim(),
        internalAttendeeIds: payload.internalAttendeeIds,
        externalAttendeeNames,
        actionItems: payload.actionItems.trim() || undefined,
      };

      await dataService.addEngagement(created);
      engagements.value = sortEngagementsDesc([...engagements.value, created]);
      engagementPage.value = 1;
      toastStore.success('Engagement logged.');
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to log client engagement:', err);
      return { ok: false, error: 'Unable to log engagement.' };
    } finally {
      processing.value = false;
    }
  };

  /**
   * Adds or updates a client contact, enforcing exclusive primary contact status.
   */
  const saveContact = async (
    payload: ContactFormPayload,
    editingContact: ClientContact | null,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canManageContacts.value || !client.value) {
      return { ok: false, error: 'You do not have permission to manage contacts.' };
    }
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };

    if (!payload.name.trim() || !payload.role.trim() || !payload.email.trim()) {
      return { ok: false, error: 'Name, role, and email address are required.' };
    }

    processing.value = true;
    try {
      const existingContacts = client.value.contacts ?? [];
      const targetId = editingContact?.id ?? createEntityId('cc');
      const nextContact: ClientContact = {
        id: targetId,
        name: payload.name.trim(),
        role: payload.role.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim() || undefined,
        isPrimary: payload.isPrimary,
        archived: editingContact?.archived ?? false,
      };

      const normalizedList = editingContact
        ? existingContacts.map((c) => (c.id === targetId ? nextContact : c))
        : [...existingContacts, nextContact];

      const finalContacts = payload.isPrimary
        ? normalizedList.map((c) => ({ ...c, isPrimary: c.id === targetId }))
        : normalizedList;

      const updated: Client = { ...client.value, contacts: finalContacts };
      await dataService.updateClient(updated);
      client.value = updated;
      toastStore.success(editingContact ? 'Contact updated.' : 'Contact added.');
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to save contact:', err);
      return { ok: false, error: 'Unable to save contact.' };
    } finally {
      processing.value = false;
    }
  };

  /**
   * Soft-archives a client contact and clears its primary flag.
   */
  const archiveContact = async (contact: ClientContact): Promise<boolean> => {
    if (!canManageContacts.value || !client.value || processing.value) {
      toastStore.error('You do not have permission to archive contacts.');
      return false;
    }

    processing.value = true;
    try {
      const updatedContacts = (client.value.contacts ?? []).map((c) =>
        c.id === contact.id ? { ...c, archived: true, isPrimary: false } : c,
      );
      const updated: Client = { ...client.value, contacts: updatedContacts };
      await dataService.updateClient(updated);
      client.value = updated;
      toastStore.success(`Archived contact "${contact.name}".`);
      return true;
    } catch (err: unknown) {
      logger.error('Failed to archive contact:', err);
      toastStore.error('Unable to archive contact.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  return {
    client,
    loading,
    processing,
    timeFilter,
    engagementPage,
    totalEngagementPages,
    paginatedEngagements,
    engagements,
    filteredProjects,
    activeSectors,
    activeStaff,
    activeContacts,
    primaryContact,
    clientOwners,
    latestEngagement,
    sectorLookup,
    staffLookup,
    kpis,
    distributionSlices,
    canEditCrm,
    canManageContacts,
    canAddEngagement,
    canAddProject,
    getProjectDisplayBudget,
    updateClientDetails,
    createOpportunity,
    logEngagement,
    saveContact,
    archiveContact,
    defaultTodayKey: () => formatDateKey(new Date()),
  };
};
