import { defineStore } from 'pinia';
import { computed, ref, shallowRef, type ShallowRef } from 'vue';
import * as crmService from '@/services/crm.service';
import { dataService } from '@/services/data.service';
import { referenceSource } from '@/services/referenceSync.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import type { ActionItem, Client, Engagement, Project, Stakeholder } from '@/types';
import type { ReferenceCollection } from '@/utils/crmDerived';
import type { ActionDraft, CrmWriteSet } from '@/utils/crmWrites';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { buildOrgIndex } from '@/utils/orgTree';
import { arraySink, startReferenceSync, type ReferenceSync } from '@/utils/referenceSync';

export type CrmActionResult = { ok: boolean; error?: string; id?: string };

const upsert = <T extends { id: string }>(list: T[], items: T[]): T[] => {
  if (items.length === 0) return list;
  const byId = new Map(items.map((item) => [item.id, item]));
  const kept = list.map((item) => byId.get(item.id) ?? item);
  const existing = new Set(list.map((item) => item.id));
  return [...kept, ...items.filter((item) => !existing.has(item.id))];
};

/**
 * Holds the CRM's reference records (organisation tree, people, projects) and every CRM write; activity is read through the crmActivity store.
 */
export const useCrmStore = defineStore('crm', () => {
  const clients = shallowRef<Client[]>([]);
  const stakeholders = shallowRef<Stakeholder[]>([]);
  const projects = shallowRef<Project[]>([]);
  const isLoaded = ref(false);
  let loadPromise: Promise<void> | null = null;
  let referenceSyncs: ReferenceSync[] = [];
  let syncFailureShown = false;

  const orgIndex = computed(() => buildOrgIndex(clients.value));
  const stakeholderLookup = computed(() => new Map(stakeholders.value.map((s) => [s.id, s])));
  const projectLookup = computed(() => new Map(projects.value.map((p) => [p.id, p])));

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

  const applyWriteSet = (set: CrmWriteSet): void => {
    useCrmActivityStore().noteWriteSet(set);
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
   * Starts the reference syncs once and waits for their first data and the config lists; concurrent callers share one request.
   */
  const ensureLoaded = async (): Promise<void> => {
    if (isLoaded.value) return;
    const configLists = useConfigListsStore();
    loadPromise ??= Promise.all([
      ...startReferenceSyncs().map((sync) => sync.ready),
      configLists.ensureLoaded(),
    ])
      .then(() => {
        isLoaded.value = configLists.isLoaded;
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
      await crmService.saveClientRecord(record, prev, ctx);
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
      const { stakeholder: saved } = await crmService.saveStakeholderRecord(next, ctx, fields);
      stakeholders.value = upsert(stakeholders.value, [saved]);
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
      projects.value = upsert(projects.value, [next]);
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
    projects,
    isLoaded,
    orgIndex,
    stakeholderLookup,
    projectLookup,
    ensureLoaded,
    stopReferenceSyncs,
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
