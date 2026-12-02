import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import * as crmService from '@/services/crm.service';
import { dataService } from '@/services/data.service';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import type { ActionItem, Organisation, Touchpoint, Project, Person } from '@/types';
import type { ActionDraft, CrmWriteSet } from '@/utils/crmWrites';
import { createEntityId } from '@/utils/id';
import { logger } from '@/utils/logger';
import { buildOrgIndex } from '@/utils/orgTree';

export type CrmActionResult = { ok: boolean; error?: string; id?: string };

/** The kinds of reference record the store holds, each re-readable on its own. */
export type CrmReferenceKind = 'organisations' | 'people' | 'projects';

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
  const organisations = shallowRef<Organisation[]>([]);
  const people = shallowRef<Person[]>([]);
  const projects = shallowRef<Project[]>([]);
  const isLoaded = ref(false);
  let loadPromise: Promise<void> | null = null;

  const orgIndex = computed(() => buildOrgIndex(organisations.value));
  const personLookup = computed(() => new Map(people.value.map((s) => [s.id, s])));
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
      people: personLookup.value,
      currentStaffId: staffId,
      now: () => new Date(),
      newId: createEntityId,
    };
  };

  const notSignedIn = (): CrmActionResult =>
    fail('You need to be signed in to make changes.', null);

  /** People re-read per request, within the API's id limit. */
  const REFRESH_CHUNK = 500;
  /** The latest refresh requested for each person, so an older, slower answer never overwrites a newer one. */
  const refreshGeneration = new Map<string, number>();

  /** Marks a person's record as just written, so any refresh already in flight for them is dropped. */
  const advanceGeneration = (id: string): number => {
    const generation = (refreshGeneration.get(id) ?? 0) + 1;
    refreshGeneration.set(id, generation);
    return generation;
  };

  /**
   * Re-reads the given people through the API and upserts them, so dates derived from activity update without a reload.
   */
  const refreshPeople = async (ids: string[]): Promise<void> => {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    const issued = new Map(unique.map((id) => [id, advanceGeneration(id)] as const));
    try {
      for (let start = 0; start < unique.length; start += REFRESH_CHUNK) {
        const fresh = await dataService.getPeople(unique.slice(start, start + REFRESH_CHUNK));
        people.value = upsert(
          people.value,
          fresh.filter((p) => refreshGeneration.get(p.id) === issued.get(p.id)),
        );
      }
    } catch (err: unknown) {
      logger.error('[crm] refreshing people failed', err);
      useToastStore().error(
        'Saved, but unable to refresh the people involved. Reload to see them.',
      );
    }
  };

  /** Records a committed write in the activity cache, then refreshes every person it touched. */
  const applyWriteSet = async (set: CrmWriteSet): Promise<void> => {
    await refreshPeople(useCrmActivityStore().noteWriteSet(set));
  };

  const reportLoadFailure = (err: unknown): void => {
    logger.error('[crm] loading reference records failed', err);
    useToastStore().error('Unable to load CRM data.');
  };

  const readers: Record<CrmReferenceKind, () => Promise<void>> = {
    organisations: async () => {
      organisations.value = await dataService.getOrganisations();
    },
    people: async () => {
      const fresh = await dataService.getPeople();
      fresh.forEach((p) => advanceGeneration(p.id));
      people.value = fresh;
    },
    projects: async () => {
      projects.value = await dataService.getCrmProjects();
    },
  };

  /**
   * Loads organisations, people, projects and the config lists once; concurrent callers share one request.
   */
  const ensureLoaded = async (): Promise<void> => {
    if (isLoaded.value) return;
    const configLists = useConfigListsStore();
    loadPromise ??= Promise.all([
      readers.organisations(),
      readers.people(),
      readers.projects(),
      configLists.ensureLoaded(),
    ])
      .then(() => {
        isLoaded.value = configLists.isLoaded;
      })
      .catch(reportLoadFailure)
      .finally(() => {
        loadPromise = null;
      });
    await loadPromise;
  };

  /**
   * Re-reads one kind of reference record (or all three) after another browser's change.
   */
  const reload = async (kind?: CrmReferenceKind): Promise<void> => {
    const kinds = kind ? [kind] : (Object.keys(readers) as CrmReferenceKind[]);
    try {
      await Promise.all(kinds.map((k) => readers[k]()));
    } catch (err: unknown) {
      reportLoadFailure(err);
    }
  };

  /**
   * Creates or updates an organisation unit.
   */
  const saveOrganisation = async (organisation: Organisation): Promise<CrmActionResult> => {
    if (!context()) return notSignedIn();
    const now = new Date().toISOString();
    const prev = organisations.value.find((c) => c.id === organisation.id);
    const record: Organisation = prev
      ? { ...organisation, updatedAt: now }
      : { ...organisation, createdAt: organisation.createdAt ?? now, updatedAt: now };
    try {
      const saved = await crmService.saveOrganisationRecord(record, prev);
      organisations.value = upsert(organisations.value, [saved]);
      return { ok: true, id: saved.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${organisation.name}".`, err);
    }
  };

  /**
   * Creates or updates a person; pass `fields` to write only those fields.
   */
  const savePerson = async (
    next: Person,
    fields?: readonly (keyof Person)[],
  ): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      const saved = await crmService.savePersonRecord(next, ctx, fields);
      advanceGeneration(saved.id);
      people.value = upsert(people.value, [saved]);
      return { ok: true, id: saved.id };
    } catch (err: unknown) {
      return fail(`Unable to save "${next.fullName}".`, err);
    }
  };

  /**
   * Logs or edits a touchpoint (and its actions, when given) and refreshes the people it affects.
   */
  const saveTouchpoint = async (
    next: Touchpoint,
    actionDrafts?: ActionDraft[],
  ): Promise<CrmActionResult> => {
    const ctx = context();
    if (!ctx) return notSignedIn();
    try {
      await applyWriteSet(await crmService.saveTouchpoint(next, ctx, actionDrafts));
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
      await applyWriteSet(await crmService.deleteTouchpoint(id, ctx));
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
      const saved = await dataService.updateProjectRelationship(next);
      projects.value = upsert(projects.value, [saved]);
      return { ok: true, id: saved.id };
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
      await applyWriteSet(await crmService.saveAction(next, ctx));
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
      await applyWriteSet(await crmService.deleteAction(id, ctx));
      return { ok: true, id };
    } catch (err: unknown) {
      return fail('Unable to delete the action.', err);
    }
  };

  return {
    organisations,
    people,
    projects,
    isLoaded,
    orgIndex,
    personLookup,
    projectLookup,
    ensureLoaded,
    reload,
    refreshPeople,
    saveOrganisation,
    savePerson,
    saveTouchpoint,
    deleteTouchpoint,
    saveAction,
    setActionDone,
    deleteAction,
    saveProjectRelationship,
  };
});
