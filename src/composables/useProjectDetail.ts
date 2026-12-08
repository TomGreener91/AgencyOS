import { storeToRefs } from 'pinia';
import { computed, ref, watch, type Ref } from 'vue';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useStaffStore } from '@/stores/staff.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Allocation,
  Organisation,
  Project,
  ProjectClosureType,
  ProjectExpense,
  ProjectStatus,
  Quote,
  QuoteTemplate,
} from '@/types';
import { getStaffHistoryForDate } from '@/utils/capacity';
import {
  addDays,
  formatDateKey,
  getWorkingDaysCount,
  isWorkingDay,
  parseLocalDate,
} from '@/utils/date';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { calculateApprovedProjectBudget, calculateQuoteValues } from '@/utils/project';
import {
  relationshipDraftError,
  relationshipFieldsOf,
  type ProjectRelationshipDraft,
} from '@/utils/projectRelationship';

export interface EditProjectPayload {
  name: string;
  organisationId: string;
  description: string;
  startDate: string;
  dueDate: string;
  defaultUpliftMultiplier: number;
  color: string;
  isExternal: boolean;
  relationship: ProjectRelationshipDraft;
}

export interface NewExpensePayload {
  description: string;
  amount: number;
  date: string;
  category: ProjectExpense['category'];
}

export interface OptimizationSuggestion {
  staffId: string;
  staffName: string;
  jobTitle: string;
  hours: number;
  sellRate: number;
  totalValue: number;
  reason: string;
}

export interface QuoteGroupEntry {
  quoteGroupId: string;
  latest: Quote;
  history: Quote[];
}

export interface DepartmentSpend {
  name: string;
  hours: number;
  cost: number;
}

/**
 * Manages single-project financials, quotes, expenses, workflow stages, and resource optimization.
 */
export const useProjectDetail = (projectId: Ref<string>) => {
  const authStore = useAuthStore();
  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { teams } = storeToRefs(configStore);
  const { staffList, staffHistory } = storeToRefs(staffStore);

  const project = ref<Project | null>(null);
  const organisation = ref<Organisation | null>(null);
  const allocations = ref<Allocation[]>([]);
  const quotes = ref<Quote[]>([]);
  const expenses = ref<ProjectExpense[]>([]);
  const quoteTemplates = ref<QuoteTemplate[]>([]);
  const loading = ref(true);
  const processing = ref(false);
  const showAllSections = ref(false);

  let loadSequence = 0;

  const canEditProject = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'edit_project') ||
      authStore.hasAccess('projects', 'edit'),
  );
  const canCreateQuote = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'create_quote') ||
      authStore.hasAccess('projects', 'modify'),
  );
  const canApproveQuote = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'approve_quote') ||
      authStore.hasAccess('projects', 'modify'),
  );
  const canManageProject = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'edit_project') ||
      authStore.hasAccess('projects', 'manage'),
  );
  const canViewFinancials = computed(
    () => authStore.isAdmin || authStore.hasAccess('projects', 'view_financials'),
  );
  const canManageResources = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('resources', 'manage_allocations') ||
      authStore.hasAccess('resources', 'manage'),
  );
  const canEditNotesAndExpenses = computed(() => canEditProject.value || canCreateQuote.value);
  const canViewCrm = computed(() => authStore.hasAccess('crm', 'view'));

  const loadData = async (id: string): Promise<void> => {
    if (!id) {
      project.value = null;
      loading.value = false;
      return;
    }

    const seq = ++loadSequence;
    loading.value = true;

    try {
      const [loadedProject, allOrganisations, projAllocs, projQuotes, projExpenses, templates] =
        await Promise.all([
          dataService.getProjectById(id),
          dataService.getOrganisations(),
          dataService.getAllocationsByProject(id),
          dataService.getQuotesByProject(id),
          dataService.getProjectExpenses(id),
          dataService.getQuoteTemplates(),
          configStore.ensureLoaded(),
          staffStore.loadStaffDirectory(true),
        ]);

      if (seq !== loadSequence) return;

      project.value = loadedProject ?? null;
      organisation.value = loadedProject
        ? (allOrganisations.find((c) => c.id === loadedProject.organisationId) ?? null)
        : null;
      allocations.value = projAllocs;
      quotes.value = projQuotes;
      expenses.value = projExpenses;
      quoteTemplates.value = templates;
    } catch (err: unknown) {
      if (seq !== loadSequence) return;
      logger.error('Failed to load project details:', err);
      toastStore.error('Unable to load project details.');
    } finally {
      if (seq === loadSequence) {
        loading.value = false;
      }
    }
  };

  watch(
    projectId,
    (id) => {
      void loadData(id);
    },
    { immediate: true },
  );

  const staffLookup = computed(() => new Map(staffList.value.map((s) => [s.id, s])));
  const teamLookup = computed(() => new Map(teams.value.map((t) => [t.id, t])));

  const quoteGroups = computed<QuoteGroupEntry[]>(() => {
    const map = new Map<string, Quote[]>();
    for (const q of quotes.value) {
      const list = map.get(q.quoteGroupId) ?? [];
      list.push(q);
      map.set(q.quoteGroupId, list);
    }

    const entries: QuoteGroupEntry[] = [];
    for (const [quoteGroupId, groupVersions] of map.entries()) {
      const sorted = [...groupVersions].sort((a, b) => b.version - a.version);
      if (sorted[0]) {
        entries.push({
          quoteGroupId,
          latest: sorted[0],
          history: sorted.slice(1),
        });
      }
    }

    return entries.sort((a, b) => b.latest.dateCreated.localeCompare(a.latest.dateCreated));
  });

  const approvedBudget = computed(() => calculateApprovedProjectBudget(quotes.value));

  const approvedLevy = computed(() => {
    const latestApproved = new Map<string, Quote>();
    for (const q of quotes.value) {
      if (q.status !== 'Approved' || !q.quoteGroupId) continue;
      const existing = latestApproved.get(q.quoteGroupId);
      if (!existing || q.version > existing.version) {
        latestApproved.set(q.quoteGroupId, q);
      }
    }

    let levySum = 0;
    for (const q of latestApproved.values()) {
      levySum += calculateQuoteValues(q).externalLevyAmount;
    }
    return levySum;
  });

  const budgetToTrackAgainst = computed(() => {
    if (approvedBudget.value > 0) return approvedBudget.value;
    return project.value?.estimatedBudgetValue ?? 0;
  });

  const financials = computed(() => {
    const proj = project.value;
    const uplift = proj?.defaultUpliftMultiplier ?? 1.6;
    const todayMidnight = parseLocalDate(formatDateKey(new Date()));

    let actualLabor = 0;
    let committed = 0;
    let tentative = 0;
    let investmentTotal = 0;
    const deptMap = new Map<string, DepartmentSpend>();

    for (const alloc of allocations.value) {
      const member = staffLookup.value.get(alloc.staffId);
      if (!member) continue;

      const aStart = parseLocalDate(alloc.startDate);
      const aEnd = parseLocalDate(alloc.endDate);
      if (Number.isNaN(aStart.getTime()) || Number.isNaN(aEnd.getTime())) continue;

      const totalWorkingDays = getWorkingDaysCount(aStart, aEnd, member.workingDays);
      if (totalWorkingDays <= 0) continue;

      const dailyHours = alloc.hours / totalWorkingDays;
      const cursor = new Date(aStart);

      while (cursor <= aEnd) {
        if (isWorkingDay(cursor, member.workingDays)) {
          const hist = getStaffHistoryForDate(member.id, cursor, staffHistory.value);
          const costRate = hist?.hourlyRate ?? 0;
          const sellRate = costRate * uplift;
          const dayCost = dailyHours * sellRate;
          const isPast = cursor < todayMidnight;

          if (alloc.billableType === 'Investment') {
            investmentTotal += dayCost;
          } else if (alloc.status === 'Provisional') {
            tentative += dayCost;
          } else if (isPast) {
            actualLabor += dayCost;
          } else {
            committed += dayCost;
          }

          if (alloc.billableType === 'Productive') {
            const teamId = member.teamId || 'unassigned';
            const teamName = teamLookup.value.get(teamId)?.name ?? 'Unassigned';
            const existing = deptMap.get(teamId) ?? { name: teamName, hours: 0, cost: 0 };
            existing.hours += dailyHours;
            existing.cost += dayCost;
            deptMap.set(teamId, existing);
          }
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    const totalExpenses = expenses.value.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
    const levy = approvedLevy.value;
    const actualTotal = actualLabor + totalExpenses + levy;
    const projectedTotal = actualTotal + committed + tentative;
    const budgetVariance = budgetToTrackAgainst.value - projectedTotal;

    return {
      actualLabor,
      committed,
      tentative,
      investmentTotal,
      expenses: totalExpenses,
      levy,
      actualTotal,
      projectedTotal,
      budgetVariance,
      isOverBudget: budgetVariance < 0,
      departmentBreakdown: Array.from(deptMap.values()).sort((a, b) => b.cost - a.cost),
    };
  });

  const updateStage = async (newStatus: ProjectStatus): Promise<void> => {
    if (!canManageProject.value || !project.value || processing.value) return;
    if (project.value.status === newStatus) return;

    processing.value = true;
    try {
      const updated = await dataService.updateProjectStatus(project.value.id, newStatus);
      if (updated) {
        project.value = updated;
        useCrmStore().cacheProject(updated);
      } else {
        project.value = { ...project.value, status: newStatus };
      }
      toastStore.success(`Project moved to ${newStatus}.`);
    } catch (err: unknown) {
      logger.error('Failed to update project stage:', err);
      toastStore.error('Unable to update project stage.');
    } finally {
      processing.value = false;
    }
  };

  const closeProject = async (
    closureType: ProjectClosureType,
    closureReason: string,
  ): Promise<boolean> => {
    if (!canManageProject.value || !project.value || processing.value) return false;
    processing.value = true;
    try {
      const updated: Project = {
        ...project.value,
        status: 'Closed',
        closureType,
        closureReason,
      };
      const saved = await dataService.updateProject(updated);
      project.value = saved;
      useCrmStore().cacheProject(saved);
      toastStore.success(`Project closed as ${closureType}.`);
      return true;
    } catch (err: unknown) {
      logger.error('Failed to close project:', err);
      toastStore.error('Unable to close project.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  const saveNotes = async (kind: 'briefing' | 'closeout', notes: string): Promise<void> => {
    if (!canEditNotesAndExpenses.value || !project.value) return;
    const current =
      kind === 'briefing'
        ? (project.value.briefingNotes ?? '')
        : (project.value.closeoutNotes ?? '');
    if (notes === current) return;

    try {
      const updated: Project =
        kind === 'briefing'
          ? { ...project.value, briefingNotes: notes }
          : { ...project.value, closeoutNotes: notes };
      await dataService.updateProjectNotes(project.value.id, kind, notes);
      project.value = updated;
      toastStore.success(kind === 'briefing' ? 'Briefing notes saved.' : 'Closeout notes saved.');
    } catch (err: unknown) {
      logger.error(`Failed to save ${kind} notes:`, err);
      toastStore.error('Unable to save notes.');
    }
  };

  const saveEstimatedBudget = async (budget: number): Promise<boolean> => {
    if (!canEditProject.value || !project.value || processing.value) return false;
    processing.value = true;
    try {
      const sanitizedBudget = Number.isFinite(budget) ? Math.max(0, budget) : 0;
      const updated: Project = { ...project.value, estimatedBudgetValue: sanitizedBudget };
      const saved = await dataService.updateProject(updated);
      project.value = saved;
      useCrmStore().cacheProject(saved);
      toastStore.success('Estimated budget updated.');
      return true;
    } catch (err: unknown) {
      logger.error('Failed to update estimated budget:', err);
      toastStore.error('Unable to update estimated budget.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  const saveProjectDetails = async (
    payload: EditProjectPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canEditProject.value || !project.value) {
      return { ok: false, error: 'You do not have permission to edit project details.' };
    }
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };
    if (!payload.name.trim() || !payload.startDate) {
      return { ok: false, error: 'Project name and start date are required.' };
    }
    if (!payload.organisationId) return { ok: false, error: 'Please select an organisation.' };
    const relationshipError = relationshipDraftError(
      payload.relationship,
      useConfigListsStore().customFields,
    );
    if (relationshipError) return { ok: false, error: relationshipError };

    processing.value = true;
    try {
      const updated: Project = {
        ...project.value,
        ...relationshipFieldsOf(payload.relationship),
        organisationId: payload.organisationId,
        name: payload.name.trim(),
        description: payload.description.trim(),
        startDate: payload.startDate,
        dueDate: payload.dueDate || '',
        defaultUpliftMultiplier:
          Number.isFinite(payload.defaultUpliftMultiplier) && payload.defaultUpliftMultiplier >= 1
            ? payload.defaultUpliftMultiplier
            : 1.6,
        color: payload.color || '#3b82f6',
        isExternal: payload.isExternal,
      };
      const saved = await dataService.updateProject(updated);
      if (updated.organisationId !== project.value.organisationId) {
        organisation.value =
          (await dataService.getOrganisationById(updated.organisationId)) ?? null;
      }
      project.value = saved;
      useCrmStore().cacheProject(saved);
      toastStore.success('Project details updated.');
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to update project details:', err);
      return { ok: false, error: 'Unable to update project details.' };
    } finally {
      processing.value = false;
    }
  };

  const saveClosureOutcome = async (
    closureType: ProjectClosureType,
    closureReason: string,
  ): Promise<boolean> => {
    if (!canManageProject.value || !project.value || processing.value) return false;
    processing.value = true;
    try {
      const updated: Project = {
        ...project.value,
        closureType,
        closureReason,
      };
      const saved = await dataService.updateProject(updated);
      project.value = saved;
      useCrmStore().cacheProject(saved);
      toastStore.success('Project closeout outcome updated.');
      return true;
    } catch (err: unknown) {
      logger.error('Failed to update closure outcome:', err);
      toastStore.error('Unable to update closure outcome.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  const addExpense = async (
    payload: NewExpensePayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canEditNotesAndExpenses.value || !project.value) {
      return { ok: false, error: 'You do not have permission to add expenses.' };
    }
    if (processing.value) return { ok: false, error: 'Another operation is in progress.' };
    if (!payload.description.trim() || !payload.date) {
      return { ok: false, error: 'Description and date are required.' };
    }
    if (!Number.isFinite(payload.amount) || payload.amount < 0) {
      return { ok: false, error: 'Amount must be 0 or greater.' };
    }

    processing.value = true;
    try {
      const created: ProjectExpense = {
        id: createEntityId('pexp'),
        projectId: project.value.id,
        description: payload.description.trim(),
        amount: payload.amount,
        date: payload.date,
        category: payload.category,
      };
      await dataService.addProjectExpense(created);
      expenses.value = [created, ...expenses.value];
      toastStore.success('Expense logged.');
      return { ok: true };
    } catch (err: unknown) {
      logger.error('Failed to add expense:', err);
      return { ok: false, error: 'Unable to save expense.' };
    } finally {
      processing.value = false;
    }
  };

  const deleteExpense = async (expense: ProjectExpense): Promise<boolean> => {
    if (!canEditNotesAndExpenses.value || !project.value || processing.value) return false;
    processing.value = true;
    try {
      await dataService.deleteProjectExpense(project.value.id, expense.id);
      expenses.value = expenses.value.filter((e) => e.id !== expense.id);
      toastStore.success('Expense deleted.');
      return true;
    } catch (err: unknown) {
      logger.error('Failed to delete expense:', err);
      toastStore.error('Unable to delete expense.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  const saveQuote = async (quote: Quote): Promise<void> => {
    if (!canCreateQuote.value) {
      throw new Error('You do not have permission to create quotes.');
    }
    await dataService.addQuote(quote);
    quotes.value = [...quotes.value, quote];
    toastStore.success(`Saved quote "${quote.description}" (v${quote.version}).`);
  };

  const updateQuoteStatus = async (quote: Quote, status: Quote['status']): Promise<void> => {
    if (!canApproveQuote.value || processing.value) {
      toastStore.error('You do not have permission to change quote status.');
      return;
    }
    processing.value = true;
    try {
      const updated: Quote = { ...quote, status };
      await dataService.updateQuote(updated);
      quotes.value = quotes.value.map((q) => (q.id === updated.id ? updated : q));
      toastStore.success(`Quote marked ${status}.`);
    } catch (err: unknown) {
      logger.error('Failed to update quote status:', err);
      toastStore.error('Unable to update quote status.');
    } finally {
      processing.value = false;
    }
  };

  const generateOptimizationSuggestions = (): OptimizationSuggestion[] => {
    const remaining = financials.value.budgetVariance;
    const proj = project.value;
    if (!proj || remaining <= 0) return [];

    const uplift = proj.defaultUpliftMultiplier || 1.6;
    const todayKey = formatDateKey(new Date());
    const projectStaffIds = new Set(allocations.value.map((a) => a.staffId));

    const candidates = staffList.value
      .filter((s) => !s.archived)
      .map((s) => {
        const lowerTitle = s.jobTitle.toLowerCase();
        const seniority =
          lowerTitle.includes('director') || lowerTitle.includes('head')
            ? 40
            : lowerTitle.includes('senior')
              ? 30
              : lowerTitle.includes('mid')
                ? 20
                : 10;
        const priorityScore = (projectStaffIds.has(s.id) ? 1000 : 0) + seniority;
        const costRate =
          getStaffHistoryForDate(s.id, todayKey, staffHistory.value)?.hourlyRate || 50;
        const sellRate = costRate * uplift;
        return { staff: s, priorityScore, sellRate };
      })
      .sort((a, b) => b.priorityScore - a.priorityScore);

    if (candidates.length === 0) return [];

    const proposed = new Map<string, OptimizationSuggestion>();
    let budgetLeft = remaining;
    let iterations = 0;
    const SOFT_CAP = 160;
    const CHUNKS = [8, 4, 1, 0.25];

    while (budgetLeft > 25 && iterations < 100) {
      iterations += 1;
      let allocatedInPass = false;

      for (const candidate of candidates) {
        if (budgetLeft <= 25) break;
        const currentEntry = proposed.get(candidate.staff.id);
        const currentHours = currentEntry?.hours ?? 0;

        const hasProjectStaffUnderCap = candidates.some(
          (c) =>
            projectStaffIds.has(c.staff.id) && (proposed.get(c.staff.id)?.hours ?? 0) < SOFT_CAP,
        );
        if (!projectStaffIds.has(candidate.staff.id) && hasProjectStaffUnderCap) {
          continue;
        }

        const chunk = CHUNKS.find((h) => h * candidate.sellRate <= budgetLeft);
        if (!chunk) continue;

        const addValue = chunk * candidate.sellRate;
        budgetLeft -= addValue;
        allocatedInPass = true;

        const reason =
          candidate.priorityScore >= 1040
            ? 'Priority: Project Director'
            : candidate.priorityScore >= 1000
              ? 'Priority: Project Team'
              : 'Additional Capacity Required';

        proposed.set(candidate.staff.id, {
          staffId: candidate.staff.id,
          staffName: candidate.staff.fullName,
          jobTitle: candidate.staff.jobTitle,
          hours: currentHours + chunk,
          sellRate: candidate.sellRate,
          totalValue: (currentEntry?.totalValue ?? 0) + addValue,
          reason,
        });
      }

      if (!allocatedInPass) break;
    }

    return Array.from(proposed.values()).sort((a, b) => b.totalValue - a.totalValue);
  };

  const applyOptimizationSuggestions = async (
    suggestions: OptimizationSuggestion[],
  ): Promise<boolean> => {
    if (
      !canManageResources.value ||
      !project.value ||
      suggestions.length === 0 ||
      processing.value
    ) {
      return false;
    }

    processing.value = true;
    try {
      const tomorrow = addDays(new Date(), 1);
      const endTarget = addDays(tomorrow, 5);
      const startDate = formatDateKey(tomorrow);
      const endDate = formatDateKey(endTarget);

      const newAllocs: Allocation[] = suggestions.map((s) => ({
        id: createEntityId('alloc_ai'),
        projectId: project.value!.id,
        staffId: s.staffId,
        hours: s.hours,
        startDate,
        endDate,
        status: 'Provisional',
        billableType: 'Productive',
        notes: 'AI Budget Optimization',
      }));

      await Promise.all(newAllocs.map((a) => dataService.addAllocation(a)));
      allocations.value = await dataService.getAllocationsByProject(project.value.id);
      toastStore.success(`Applied ${newAllocs.length} provisional allocation(s).`);
      return true;
    } catch (err: unknown) {
      logger.error('Failed to apply AI optimization:', err);
      toastStore.error('Unable to apply optimization allocations.');
      return false;
    } finally {
      processing.value = false;
    }
  };

  return {
    project,
    organisation,
    allocations,
    quoteGroups,
    expenses,
    quoteTemplates,
    loading,
    processing,
    showAllSections,
    approvedBudget,
    approvedLevy,
    budgetToTrackAgainst,
    financials,
    canEditProject,
    canCreateQuote,
    canApproveQuote,
    canManageProject,
    canViewFinancials,
    canManageResources,
    canEditNotesAndExpenses,
    canViewCrm,
    updateStage,
    closeProject,
    saveNotes,
    saveEstimatedBudget,
    saveProjectDetails,
    saveClosureOutcome,
    addExpense,
    deleteExpense,
    saveQuote,
    updateQuoteStatus,
    generateOptimizationSuggestions,
    applyOptimizationSuggestions,
    defaultTodayKey: () => formatDateKey(new Date()),
  };
};
