import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCrmStore } from '@/stores/crm.store';
import { useToastStore } from '@/stores/toast.store';
import type { Organisation, Person, Project } from '@/types';

const {
  getOrganisations,
  getPeople,
  getCrmProjects,
  getProjects,
  updateProjectRelationship,
  saveOrganisationRecord,
  savePersonRecord,
  saveAction,
  noteWriteSet,
} = vi.hoisted(() => ({
  getOrganisations: vi.fn<() => Promise<Organisation[]>>(),
  getPeople: vi.fn<(ids?: readonly string[]) => Promise<Person[]>>(),
  getCrmProjects: vi.fn<() => Promise<Project[]>>(),
  getProjects: vi.fn<() => Promise<Project[]>>(),
  updateProjectRelationship: vi.fn<(project: Project) => Promise<Project>>(),
  saveOrganisationRecord: vi.fn<(next: Organisation) => Promise<Organisation>>(),
  savePersonRecord: vi.fn<(next: Person) => Promise<Person>>(),
  saveAction: vi.fn<() => Promise<unknown>>(),
  noteWriteSet: vi.fn<() => string[]>(),
}));

vi.mock('@/services/data.service', () => ({
  dataService: {
    getOrganisations,
    getPeople,
    getCrmProjects,
    getProjects,
    updateProjectRelationship,
  },
}));
vi.mock('@/services/crm.service', () => ({
  saveOrganisationRecord,
  savePersonRecord,
  saveAction,
}));
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ currentUser: { id: 'st_1' } }) }));
vi.mock('@/stores/crmActivity.store', () => ({ useCrmActivityStore: () => ({ noteWriteSet }) }));
vi.mock('@/stores/configLists.store', () => ({
  useConfigListsStore: () => ({ ensureLoaded: () => Promise.resolve(), isLoaded: true }),
}));
vi.mock('@/utils/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const unit = { id: 'cl_1', name: 'Acme' } as Organisation;
const person = { id: 'pp_1', fullName: 'Ann', organisationId: 'cl_1' } as Person;
const project = { id: 'prj_1', name: 'Launch', organisationId: 'cl_1' } as Project;

describe('crm store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    getOrganisations.mockReset().mockResolvedValue([unit]);
    getPeople.mockReset().mockResolvedValue([person]);
    getCrmProjects.mockReset().mockResolvedValue([project]);
    getProjects.mockReset().mockResolvedValue([]);
    saveAction.mockReset();
    noteWriteSet.mockReset().mockReturnValue([]);
  });

  it('loads organisations, people and projects once for concurrent callers', async () => {
    const store = useCrmStore();

    await Promise.all([store.ensureLoaded(), store.ensureLoaded()]);
    await store.ensureLoaded();

    expect(getOrganisations).toHaveBeenCalledTimes(1);
    expect(getPeople).toHaveBeenCalledTimes(1);
    expect(getCrmProjects).toHaveBeenCalledTimes(1);
    expect(getProjects).not.toHaveBeenCalled();
    expect(store.isLoaded).toBe(true);
    expect(store.organisations).toEqual([unit]);
    expect(store.people).toEqual([person]);
    expect(store.projects).toEqual([project]);
  });

  it('shows a toast when loading fails', async () => {
    getPeople.mockRejectedValue(new Error('offline'));
    const store = useCrmStore();

    await store.ensureLoaded();

    expect(store.isLoaded).toBe(false);
    expect(useToastStore().toasts.map((t) => t.message)).toEqual(['Unable to load CRM data.']);
  });

  it('re-reads one kind of record after another browser’s change', async () => {
    const store = useCrmStore();
    await store.ensureLoaded();
    const renamed = { ...person, fullName: 'Ann Lee' };
    getPeople.mockResolvedValue([renamed]);

    await store.reload('people');

    expect(store.people).toEqual([renamed]);
    expect(getOrganisations).toHaveBeenCalledTimes(1);
  });

  it('re-reads projects through the CRM read, not the Projects module’s', async () => {
    const store = useCrmStore();
    await store.ensureLoaded();
    const influenced = { ...project, influenced: true, approvedRevenue: 1200 };
    getCrmProjects.mockResolvedValue([influenced]);

    await store.reload('projects');

    expect(store.projects).toEqual([influenced]);
    expect(getCrmProjects).toHaveBeenCalledTimes(2);
    expect(getProjects).not.toHaveBeenCalled();
  });

  it('lists the organisation the server returned, not the one it sent', async () => {
    const store = useCrmStore();
    saveOrganisationRecord.mockResolvedValue({ ...unit, name: 'Acme (stored)' });

    const result = await store.saveOrganisation({ ...unit, name: 'Acme (sent)' });

    expect(result).toEqual({ ok: true, id: 'cl_1' });
    expect(store.organisations).toEqual([{ ...unit, name: 'Acme (stored)' }]);
  });

  it('lists the person the server returned, not the one it sent', async () => {
    const store = useCrmStore();
    savePersonRecord.mockResolvedValue({ ...person, lastTouchpointAt: '2026-01-01' });

    await store.savePerson(person);

    expect(store.people).toEqual([{ ...person, lastTouchpointAt: '2026-01-01' }]);
  });

  it('lists the project the server returned after a relationship save', async () => {
    const store = useCrmStore();
    updateProjectRelationship.mockResolvedValue({ ...project, influenced: true });

    await store.saveProjectRelationship(project);

    expect(store.projects).toEqual([{ ...project, influenced: true }]);
  });

  it('tells the person when a save fails and leaves the list alone', async () => {
    const store = useCrmStore();
    saveOrganisationRecord.mockRejectedValue(new Error('409'));

    const result = await store.saveOrganisation(unit);

    expect(result.ok).toBe(false);
    expect(store.organisations).toEqual([]);
    expect(useToastStore().toasts.map((t) => t.message)).toEqual(['Unable to save "Acme".']);
  });

  describe('refreshPeople', () => {
    const ann = (extra: Partial<Person> = {}): Person => ({ ...person, ...extra });

    it('does not call the API for an empty list', async () => {
      await useCrmStore().refreshPeople([]);

      expect(getPeople).not.toHaveBeenCalled();
    });

    it('re-reads the named people and replaces them in the list', async () => {
      const store = useCrmStore();
      await store.ensureLoaded();
      getPeople.mockClear().mockResolvedValue([ann({ lastTouchpointAt: '2026-12-01' })]);

      await store.refreshPeople(['pp_1', 'pp_1']);

      expect(getPeople).toHaveBeenCalledWith(['pp_1']);
      expect(store.people).toEqual([ann({ lastTouchpointAt: '2026-12-01' })]);
    });

    it('asks for at most 500 people at a time', async () => {
      const store = useCrmStore();
      const ids = Array.from({ length: 1001 }, (_, i) => `pp_${i}`);
      getPeople.mockResolvedValue([]);

      await store.refreshPeople(ids);

      expect(getPeople.mock.calls.map(([chunk]) => chunk?.length)).toEqual([500, 500, 1]);
    });

    it('keeps the newer answer when an older refresh finishes last', async () => {
      const store = useCrmStore();
      await store.ensureLoaded();
      let releaseOlder: (people: Person[]) => void = () => undefined;
      getPeople.mockClear();
      getPeople.mockImplementationOnce(
        () => new Promise<Person[]>((resolve) => (releaseOlder = resolve)),
      );
      getPeople.mockImplementationOnce(() =>
        Promise.resolve([ann({ lastTouchpointAt: '2026-12-02' })]),
      );

      const older = store.refreshPeople(['pp_1']);
      await store.refreshPeople(['pp_1']);
      releaseOlder([ann({ lastTouchpointAt: '2026-11-01' })]);
      await older;

      expect(store.people).toEqual([ann({ lastTouchpointAt: '2026-12-02' })]);
    });

    it('keeps a saved person when an older refresh finishes after the save', async () => {
      const store = useCrmStore();
      await store.ensureLoaded();
      let releaseStale: (people: Person[]) => void = () => undefined;
      getPeople.mockClear();
      getPeople.mockImplementationOnce(
        () => new Promise<Person[]>((resolve) => (releaseStale = resolve)),
      );
      savePersonRecord.mockResolvedValue(ann({ fullName: 'Ann Saved' }));

      const stale = store.refreshPeople(['pp_1']);
      await store.savePerson(ann({ fullName: 'Ann Saved' }));
      releaseStale([ann({ fullName: 'Ann Old' })]);
      await stale;

      expect(store.people).toEqual([ann({ fullName: 'Ann Saved' })]);
    });

    it('tells the person when the refresh fails, without throwing', async () => {
      const store = useCrmStore();
      getPeople.mockRejectedValue(new Error('offline'));

      await expect(store.refreshPeople(['pp_1'])).resolves.toBeUndefined();

      expect(useToastStore().toasts).toHaveLength(1);
    });

    it('runs after a committed save for every person the write set touched', async () => {
      const store = useCrmStore();
      await store.ensureLoaded();
      saveAction.mockResolvedValue({});
      noteWriteSet.mockReturnValue(['pp_1']);
      getPeople.mockClear().mockResolvedValue([ann({ nextStepDueAt: '2026-12-09' })]);

      const result = await store.saveAction({ id: 'a1' } as never);

      expect(result.ok).toBe(true);
      expect(getPeople).toHaveBeenCalledWith(['pp_1']);
      expect(store.people).toEqual([ann({ nextStepDueAt: '2026-12-09' })]);
    });

    it('still reports the save as done when the refresh fails', async () => {
      const store = useCrmStore();
      saveAction.mockResolvedValue({});
      noteWriteSet.mockReturnValue(['pp_1']);
      getPeople.mockRejectedValue(new Error('offline'));

      const result = await store.saveAction({ id: 'a1' } as never);

      expect(result.ok).toBe(true);
    });
  });
});
