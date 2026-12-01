import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { usingEmulators } from '@/lib/firebase';
import * as crmService from '@/services/crm.service';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  ActionItem,
  Client,
  Engagement,
  Project,
  Quote,
  LevelHistoryEntry,
  Stakeholder,
} from '@/types';
import { meetingTypeIds } from '@/utils/crmDerived';
import type { ActionDraft, CrmWriteSet } from '@/utils/crmWrites';
import { checkDerivedParity } from '@/utils/derivedParity';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { isInfluenced } from '@/utils/pipeline';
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
 * Holds every CRM record (organisation tree, people, touchpoints, actions, projects) and their writes.
 */
export const useCrmStore = defineStore('crm', () => {
  const clients = ref<Client[]>([]);
  const stakeholders = ref<Stakeholder[]>([]);
  const engagements = ref<Engagement[]>([]);
  const actions = ref<ActionItem[]>([]);
  const levelHistory = ref<LevelHistoryEntry[]>([]);
  const projects = ref<Project[]>([]);
  const quotes = ref<Quote[]>([]);
  const isLoaded = ref(false);
  const isLoading = ref(false);
  let loadPromise: Promise<void> | null = null;
  let loadedAt = 0;
  let stale = false;

  const orgIndex = computed(() => buildOrgIndex(clients.value));
  const stakeholderLookup = computed(() => new Map(stakeholders.value.map((s) => [s.id, s])));
  const projectLookup = computed(() => new Map(projects.value.map((p) => [p.id, p])));
  const engagementLookup = computed(() => new Map(engagements.value.map((e) => [e.id, e])));
  const actionLookup = computed(() => new Map(actions.value.map((a) => [a.id, a])));
  const actionsByTouchpoint = computed(() => {
    const byTouchpoint = new Map<string, ActionItem[]>();
    for (const action of [...actions.value].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
      if (!action.touchpointId) continue;
      byTouchpoint.set(action.touchpointId, [
        ...(byTouchpoint.get(action.touchpointId) ?? []),
        action,
      ]);
    }
    return byTouchpoint;
  });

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
      actions: actions.value,
      stakeholders: stakeholderLookup.value,
      currentStaffId: staffId,
      now: () => new Date(),
      newId: createEntityId,
    };
  };

  const notSignedIn = (): CrmActionResult =>
    fail('You need to be signed in to make changes.', null);

  /** Recomputes `influenced` in memory for projects sharing a person with the changed touchpoints, until the trigger confirms. */
  const patchInfluenced = (before: Engagement[], changed: Engagement[]): void => {
    const people = new Set(
      [...before, ...changed].flatMap((engagement) => engagement.stakeholderIds ?? []),
    );
    if (people.size === 0) return;
    projects.value = projects.value.map((project) => {
      if (!(project.stakeholderIds ?? []).some((id) => people.has(id))) return project;
      const influenced = isInfluenced(project, engagements.value);
      return influenced === project.influenced ? project : { ...project, influenced };
    });
  };

  const applyWriteSet = (set: CrmWriteSet): void => {
    const deleted = new Set(set.deleteEngagementIds);
    const touchedIds = new Set([...deleted, ...set.engagements.map((e) => e.id)]);
    const before = engagements.value.filter((e) => touchedIds.has(e.id));
    engagements.value = upsert(
      engagements.value.filter((e) => !deleted.has(e.id)),
      set.engagements,
    );
    patchInfluenced(before, set.engagements);
    const deletedActions = new Set(set.deleteActionIds);
    actions.value = upsert(
      actions.value.filter((a) => !deletedActions.has(a.id)),
      set.actions,
    );
    stakeholders.value = upsert(stakeholders.value, set.stakeholders);
    levelHistory.value = [...levelHistory.value, ...set.levelHistory];
  };

  /** Logs any stored derived field that disagrees with a recompute from the loaded arrays (emulator only). */
  const logDerivedParity = (): void => {
    try {
      runDerivedParity();
    } catch (err: unknown) {
      logger.error('[crm] parity check failed', err);
    }
  };

  const runDerivedParity = (): void => {
    const types = [...useConfigListsStore().lookup('touchpointTypes').values()];
    const meetingIds = meetingTypeIds(types);
    const mismatches = checkDerivedParity(
      {
        clients: clients.value,
        stakeholders: stakeholders.value,
        projects: projects.value,
        engagements: engagements.value,
        actions: actions.value,
        quotes: quotes.value,
      },
      { index: orgIndex.value, isMeetingType: (typeId) => !!typeId && meetingIds.has(typeId) },
    );
    if (mismatches.length === 0) logger.info('[crm] derived fields match');
    else logger.warn('[crm] derived field mismatches', mismatches.length, mismatches.slice(0, 20));
  };

  /**
   * Reloads every CRM collection plus the config lists they depend on.
   */
  const refresh = async (): Promise<void> => {
    isLoading.value = true;
    try {
      const [c, s, e, a, h, p, q] = await Promise.all([
        dataService.getClients(),
        dataService.getStakeholders(),
        dataService.getAllEngagements(),
        dataService.getActions(),
        dataService.getLevelHistory(),
        dataService.getProjects(),
        dataService.getQuotesByProject('all'),
        useConfigListsStore().ensureLoaded(),
      ]);
      clients.value = c;
      stakeholders.value = s;
      engagements.value = e;
      actions.value = a;
      levelHistory.value = h;
      projects.value = p;
      quotes.value = q;
      isLoaded.value = true;
      loadedAt = Date.now();
      stale = false;
      if (usingEmulators) logDerivedParity();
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
   * Creates or updates an organisation unit, recording relationship and importance level changes.
   */
  const saveClient = async (client: Client): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    const now = new Date().toISOString();
    const prev = clients.value.find((c) => c.id === client.id);
    const record: Client = prev
      ? { ...client, updatedAt: now }
      : { ...client, createdAt: client.createdAt ?? now, updatedAt: now };
    try {
      const history = await crmService.saveClientRecord(record, prev, ctx);
      levelHistory.value = [...levelHistory.value, ...history];
      clients.value = upsert(clients.value, [record]);
      return { ok: true, id: record.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${client.name}".`, err);
    }
  };

  /**
   * Creates or updates a person, recording role and level history; pass `fields` to write only those fields.
   */
  const saveStakeholder = async (
    next: Stakeholder,
    fields?: readonly (keyof Stakeholder)[],
  ): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      const { stakeholder: saved, history } = await crmService.saveStakeholderRecord(
        next,
        ctx,
        fields,
      );
      stakeholders.value = upsert(stakeholders.value, [saved]);
      levelHistory.value = [...levelHistory.value, ...history];
      return { ok: true, id: saved.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${next.fullName}".`, err);
    }
  };

  /**
   * Logs or edits a touchpoint (and its actions, when given) and refreshes the people it affects.
   */
  const saveTouchpoint = async (
    next: Engagement,
    actionDrafts?: ActionDraft[],
  ): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      applyWriteSet(await crmService.saveTouchpoint(next, ctx, actionDrafts));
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
   * Saves a project's relationship fields (people, pursuit details, tags) without touching delivery data.
   */
  const saveProjectRelationship = async (next: Project): Promise<CrmActionResult> => {
    try {
      await dataService.updateProjectRelationship(next);
      projects.value = upsert(projects.value, [
        { ...next, influenced: isInfluenced(next, engagements.value) },
      ]);
      return { ok: true, id: next.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${next.name}".`, err);
    }
  };

  /**
   * Creates or edits a follow-up action and refreshes the people it involves.
   */
  const saveAction = async (next: ActionItem): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      applyWriteSet(await crmService.saveAction(next, ctx));
      return { ok: true, id: next.id };
    } catch (err: unknown) {
      return fail('Unable to save the action.', err);
    }
  };

  /**
   * Marks an action done, or reopens it.
   */
  const setActionDone = async (id: string, done: boolean): Promise<CrmActionResult> => {
    const action = actionLookup.value.get(id);
    if (!action) return { ok: false, error: 'That action no longer exists.' };
    const { completedAt: _completedAt, ...open } = action;
    return saveAction(done ? { ...open, completedAt: new Date().toISOString() } : open);
  };

  /**
   * Deletes a follow-up action and refreshes the people it involved.
   */
  const deleteAction = async (id: string): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      applyWriteSet(await crmService.deleteAction(id, ctx));
      return { ok: true, id };
    } catch (err: unknown) {
      return fail('Unable to delete the action.', err);
    }
  };

  return {
    clients,
    stakeholders,
    engagements,
    actions,
    levelHistory,
    projects,
    quotes,
    isLoaded,
    isLoading,
    orgIndex,
    stakeholderLookup,
    projectLookup,
    engagementLookup,
    actionLookup,
    actionsByTouchpoint,
    ensureLoaded,
    invalidate,
    refresh,
    saveClient,
    saveStakeholder,
    saveTouchpoint,
    deleteTouchpoint,
    saveAction,
    setActionDone,
    deleteAction,
    saveProjectRelationship,
  };
});
