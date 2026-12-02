import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCrmStore } from '@/stores/crm.store';
import { useToastStore } from '@/stores/toast.store';
import type { Organisation, Person, Project } from '@/types';

const { getOrganisations, getPeople, getCrmProjects, getProjects } = vi.hoisted(() => ({
  getOrganisations: vi.fn<() => Promise<Organisation[]>>(),
  getPeople: vi.fn<() => Promise<Person[]>>(),
  getCrmProjects: vi.fn<() => Promise<Project[]>>(),
  getProjects: vi.fn<() => Promise<Project[]>>(),
}));

vi.mock('@/services/data.service', () => ({
  dataService: { getOrganisations, getPeople, getCrmProjects, getProjects },
}));
vi.mock('@/services/crm.service', () => ({}));
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ currentUser: null }) }));
vi.mock('@/stores/crmActivity.store', () => ({ useCrmActivityStore: () => ({}) }));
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
});
