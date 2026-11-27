import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import * as crmService from '@/services/crm.service';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useSettingsStore } from '@/stores/settings.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Client,
  Engagement,
  Opportunity,
  Project,
  Quote,
  ScoreSnapshot,
  ScoreSubject,
  StageHistoryEntry,
  Stakeholder,
} from '@/types';
import type { CrmWriteSet } from '@/utils/crmWrites';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { buildOrgIndex } from '@/utils/orgTree';

export type CrmActionResult = { ok: boolean; error?: string; id?: string };

const STALE_AFTER_MS = 60_000;

const upsert = <T extends { id: string }>(list: T[], items: T[]): T[] => {
  if (items.length === 0) return list;
  const byId = new Map(items.map((item) => [item.id, item]));
  const kept = list.map((item) => byId.get(item.id) ?? item);
  const existing = new Set(list.map((item) => item.id));
  return [...kept, ...items.filter((item) => !existing.has(item.id))];
};

/**
 * Holds every CRM record (organisation tree, people, touchpoints, opportunities) and their write actions.
 */
export const useCrmStore = defineStore('crm', () => {
  const clients = ref<Client[]>([]);
  const stakeholders = ref<Stakeholder[]>([]);
  const opportunities = ref<Opportunity[]>([]);
  const engagements = ref<Engagement[]>([]);
  const stageHistory = ref<StageHistoryEntry[]>([]);
  const projects = ref<Project[]>([]);
  const quotes = ref<Quote[]>([]);
  const isLoaded = ref(false);
  const isLoading = ref(false);
  let loadPromise: Promise<void> | null = null;
  let loadedAt = 0;
  let stale = false;

  const orgIndex = computed(() => buildOrgIndex(clients.value));
  const stakeholderLookup = computed(() => new Map(stakeholders.value.map((s) => [s.id, s])));
  const opportunityLookup = computed(() => new Map(opportunities.value.map((o) => [o.id, o])));
  const engagementLookup = computed(() => new Map(engagements.value.map((e) => [e.id, e])));

  const fail = (message: string, err: unknown): CrmActionResult => {
    logger.error(message, err);
    useToastStore().error(message);
    return { ok: false, error: message };
  };

  const context = (): crmService.CrmContext | null => {
    const staffId = useAuthStore().currentUser?.id;
    if (!staffId) return null;
    return {
      engagements: engagements.value,
      stakeholders: stakeholderLookup.value,
      currentStaffId: staffId,
      now: () => new Date(),
      newId: createEntityId,
    };
  };

  const notSignedIn = (): CrmActionResult =>
    fail('You need to be signed in to make changes.', null);

  const applyWriteSet = (set: CrmWriteSet): void => {
    const deleted = new Set(set.deleteEngagementIds);
    engagements.value = upsert(
      engagements.value.filter((e) => !deleted.has(e.id)),
      set.engagements,
    );
    stakeholders.value = upsert(stakeholders.value, set.stakeholders);
    stageHistory.value = [...stageHistory.value, ...set.stageHistory];
  };

  /**
   * Reloads every CRM collection plus the config and settings they depend on.
   */
  const refresh = async (): Promise<void> => {
    isLoading.value = true;
    try {
      const [c, s, o, e, h, p, q] = await Promise.all([
        dataService.getClients(),
        dataService.getStakeholders(),
        dataService.getOpportunities(),
        dataService.getAllEngagements(),
        dataService.getAllStageHistory(),
        dataService.getProjects(),
        dataService.getQuotesByProject('all'),
        useConfigListsStore().ensureLoaded(),
        useSettingsStore().ensureLoaded(),
      ]);
      clients.value = c;
      stakeholders.value = s;
      opportunities.value = o;
      engagements.value = e;
      stageHistory.value = h;
      projects.value = p;
      quotes.value = q;
      isLoaded.value = true;
      loadedAt = Date.now();
      stale = false;
    } catch (err: unknown) {
      fail('Unable to load CRM data.', err);
    } finally {
      isLoading.value = false;
    }
  };

  /**
   * Marks CRM data as out of date (e.g. after a project or quote changed elsewhere) so the next CRM page reloads it.
   */
  const invalidate = (): void => {
    stale = true;
  };

  /**
   * Loads CRM data, reloading it in the background when it is older than a minute or invalidated; concurrent callers share one request.
   */
  const ensureLoaded = async (): Promise<void> => {
    if (isLoaded.value && !stale && Date.now() - loadedAt < STALE_AFTER_MS) return;
    loadPromise ??= refresh().finally(() => {
      loadPromise = null;
    });
    await loadPromise;
  };

  /**
   * Creates or updates an organisation unit.
   */
  const saveClient = async (client: Client): Promise<CrmActionResult> => {
    const now = new Date().toISOString();
    const exists = clients.value.some((c) => c.id === client.id);
    const record: Client = exists
      ? { ...client, updatedAt: now }
      : { ...client, createdAt: client.createdAt ?? now, updatedAt: now };
    try {
      if (exists) await dataService.updateClient(record);
      else await dataService.addClient(record);
      clients.value = upsert(clients.value, [record]);
      return { ok: true, id: record.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${client.name}".`, err);
    }
  };

  /**
   * Creates or updates a person, recording role history; pass `fields` to write only those fields.
   */
  const saveStakeholder = async (
    next: Stakeholder,
    fields?: readonly (keyof Stakeholder)[],
  ): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      const saved = await crmService.saveStakeholderRecord(next, ctx, fields);
      stakeholders.value = upsert(stakeholders.value, [saved]);
      return { ok: true, id: saved.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${next.fullName}".`, err);
    }
  };

  /**
   * Logs or edits a touchpoint and refreshes the people it affects.
   */
  const saveTouchpoint = async (next: Engagement): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      applyWriteSet(await crmService.saveTouchpoint(next, ctx));
      return { ok: true, id: next.id };
    } catch (err: unknown) {
      return fail('Unable to save the touchpoint.', err);
    }
  };

  /**
   * Deletes a touchpoint and refreshes the people it involved.
   */
  const deleteTouchpoint = async (id: string): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      applyWriteSet(await crmService.deleteTouchpoint(id, ctx));
      return { ok: true, id };
    } catch (err: unknown) {
      return fail('Unable to delete the touchpoint.', err);
    }
  };

  /**
   * Moves a person to another journey stage.
   */
  const changeStage = async (
    stakeholderId: string,
    toStageId: string,
  ): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      applyWriteSet(await crmService.changeStage(stakeholderId, toStageId, ctx));
      return { ok: true, id: stakeholderId };
    } catch (err: unknown) {
      return fail('Unable to change the journey stage.', err);
    }
  };

  /**
   * Creates or updates an opportunity, stamping audit fields.
   */
  const saveOpportunity = async (next: Opportunity): Promise<CrmActionResult> => {
    const staffId = useAuthStore().currentUser?.id;
    if (!staffId) return notSignedIn();
    const now = new Date().toISOString();
    const exists = opportunities.value.some((o) => o.id === next.id);
    const record: Opportunity = exists
      ? { ...next, updatedAt: now }
      : { ...next, createdAt: now, createdBy: staffId, updatedAt: now };
    try {
      await dataService.saveOpportunity(record);
      opportunities.value = upsert(opportunities.value, [record]);
      return { ok: true, id: record.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${next.name}".`, err);
    }
  };

  /**
   * Marks the next step on a touchpoint or opportunity as done.
   */
  const completeNextStep = async (target: {
    kind: 'touchpoint' | 'opportunity';
    id: string;
  }): Promise<CrmActionResult> => {
    const completedAt = new Date().toISOString();
    if (target.kind === 'touchpoint') {
      const engagement = engagementLookup.value.get(target.id);
      if (!engagement?.nextStep) return { ok: false, error: 'No next step to complete.' };
      return saveTouchpoint({ ...engagement, nextStep: { ...engagement.nextStep, completedAt } });
    }
    const opportunity = opportunityLookup.value.get(target.id);
    if (!opportunity?.nextStep) return { ok: false, error: 'No next step to complete.' };
    return saveOpportunity({ ...opportunity, nextStep: { ...opportunity.nextStep, completedAt } });
  };

  /**
   * Stores a new score for a person or organisation and updates their latest score.
   */
  const rescore = async (
    subject: ScoreSubject,
    subjectId: string,
    snapshot: ScoreSnapshot,
  ): Promise<CrmActionResult> => {
    try {
      await crmService.rescore(subject, subjectId, snapshot);
      if (subject === 'stakeholder') {
        stakeholders.value = stakeholders.value.map((s) =>
          s.id === subjectId ? { ...s, latestScore: snapshot } : s,
        );
      } else {
        clients.value = clients.value.map((c) =>
          c.id === subjectId ? { ...c, latestScore: snapshot } : c,
        );
      }
      return { ok: true, id: snapshot.id };
    } catch (err: unknown) {
      return fail('Unable to save the score.', err);
    }
  };

  return {
    clients,
    stakeholders,
    opportunities,
    engagements,
    stageHistory,
    projects,
    quotes,
    isLoaded,
    isLoading,
    orgIndex,
    stakeholderLookup,
    opportunityLookup,
    engagementLookup,
    ensureLoaded,
    invalidate,
    refresh,
    saveClient,
    saveStakeholder,
    saveTouchpoint,
    deleteTouchpoint,
    changeStage,
    completeNextStep,
    saveOpportunity,
    rescore,
  };
});
