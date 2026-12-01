import { defineStore } from 'pinia';
import { computed, ref, shallowRef, type ShallowRef } from 'vue';
import { usingEmulators } from '@/lib/firebase';
import * as crmService from '@/services/crm.service';
import { dataService } from '@/services/data.service';
import { referenceSource } from '@/services/referenceSync.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  ActionItem,
  Client,
  Engagement,
  Project,
  LevelHistoryEntry,
  Stakeholder,
} from '@/types';
import { meetingTypeIds, type ReferenceCollection } from '@/utils/crmDerived';
import type { ActionDraft, CrmWriteSet } from '@/utils/crmWrites';
import { checkDerivedParity } from '@/utils/derivedParity';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { isInfluenced } from '@/utils/pipeline';
import { buildOrgIndex } from '@/utils/orgTree';
import { arraySink, startReferenceSync, type ReferenceSync } from '@/utils/referenceSync';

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
  const clients = shallowRef<Client[]>([]);
  const stakeholders = shallowRef<Stakeholder[]>([]);
  const engagements = ref<Engagement[]>([]);
  const actions = ref<ActionItem[]>([]);
  const levelHistory = ref<LevelHistoryEntry[]>([]);
  const projects = shallowRef<Project[]>([]);
  const isLoaded = ref(false);
  const isLoading = ref(false);
  let loadPromise: Promise<void> | null = null;
  let loadedAt = 0;
  let stale = false;
  let referenceSyncs: ReferenceSync[] = [];
  let syncFailureShown = false;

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
      activity: useCrmActivityStore(),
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
    levelHistory.value = [...levelHistory.value, ...set.levelHistory];
    useCrmActivityStore().noteWriteSet(set);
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
      },
      { index: orgIndex.value, isMeetingType: (typeId) => !!typeId && meetingIds.has(typeId) },
    );
    if (mismatches.length === 0) logger.info('[crm] derived fields match');
    else logger.warn('[crm] derived field mismatches', mismatches.length, mismatches.slice(0, 20));
  };

  /** Runs the parity check once the reference syncs have caught up with the server, so a stale cache isn't reported as drift. */
  const logDerivedParityWhenSettled = (): void => {
    if (referenceSyncs.length === 0) return;
    void Promise.all(referenceSyncs.map((sync) => sync.settled)).then(logDerivedParity);
  };

  const reportSyncFailure = (name: ReferenceCollection, err: unknown): void => {
    logger.error(`[crm] ${name} sync failed`, err);
    if (syncFailureShown) return;
    syncFailureShown = true;
    useToastStore().error('Unable to sync CRM data.');
  };

  const syncReference = <T extends { id: string; syncAt?: number }>(
    name: ReferenceCollection,
    held: ShallowRef<T[]>,
  ): ReferenceSync => {
    const sync = startReferenceSync(referenceSource<T>(name), arraySink(held), (err) =>
      reportSyncFailure(name, err),
    );
    void sync.settled.then(({ cached, changed, resynced }) => {
      logger.info(
        `[crm] ${name}: ${cached} cached, ${changed} changed${resynced ? ', re-read in full' : ''}`,
      );
    });
    return sync;
  };

  /**
   * Stops the reference syncs' listeners and forgets them, so a sign-out doesn't report their shutdown as a sync failure.
   */
  const stopReferenceSyncs = (): void => {
    for (const sync of referenceSyncs) sync.stop();
    referenceSyncs = [];
  };

  /** Starts the cache-plus-delta syncs for units, people and projects once; they run until sign-out stops them. */
  const startReferenceSyncs = (): ReferenceSync[] => {
    if (referenceSyncs.length === 0) {
      referenceSyncs = [
        syncReference('clients', clients),
        syncReference('stakeholders', stakeholders),
        syncReference('projects', projects),
      ];
      useAuthStore().onBeforeSignOut(stopReferenceSyncs);
    }
    return referenceSyncs;
  };

  /**
   * Reloads the activity collections (touchpoints, actions, level history) plus the config lists they depend on.
   */
  const refresh = async (): Promise<void> => {
    isLoading.value = true;
    try {
      const [e, a, h] = await Promise.all([
        dataService.getAllEngagements(),
        dataService.getActions(),
        dataService.getLevelHistory(),
        useConfigListsStore().ensureLoaded(),
      ]);
      engagements.value = e;
      actions.value = a;
      levelHistory.value = h;
      loadedAt = Date.now();
      stale = false;
      if (usingEmulators) logDerivedParityWhenSettled();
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
   * Starts the reference syncs once and waits for their first data, reloading activity when it is older than a minute or invalidated; concurrent callers share one request.
   */
  const ensureLoaded = async (): Promise<void> => {
    if (isLoaded.value && !stale && Date.now() - loadedAt < STALE_AFTER_MS) return;
    loadPromise ??= Promise.all([...startReferenceSyncs().map((sync) => sync.ready), refresh()])
      .then(() => {
        if (loadedAt > 0) isLoaded.value = true;
      })
      .finally(() => {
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
    let action: ActionItem | undefined;
    try {
      action = await useCrmActivityStore().action(id);
    } catch (err: unknown) {
      return fail('Unable to update the action.', err);
    }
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
    isLoaded,
    isLoading,
    orgIndex,
    stakeholderLookup,
    projectLookup,
    engagementLookup,
    actionLookup,
    actionsByTouchpoint,
    ensureLoaded,
    stopReferenceSyncs,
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
