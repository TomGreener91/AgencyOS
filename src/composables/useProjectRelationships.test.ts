import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useProjectRelationships } from '@/composables/useProjectRelationships';
import type { Project } from '@/types';

const { ensureLoaded, hasAccess } = vi.hoisted(() => ({
  ensureLoaded: vi.fn<() => Promise<void>>(),
  hasAccess: vi.fn<(page: string, action?: string) => boolean>(),
}));

// There is no DOM here, so a mounted hook runs as soon as it is registered.
vi.mock('vue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue')>()),
  onMounted: (hook: () => void) => hook(),
}));
vi.mock('@/stores/crm.store', () => ({
  useCrmStore: () => ({ ensureLoaded, personLookup: new Map() }),
}));
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ hasAccess }) }));
vi.mock('@/composables/usePersonLabels', () => ({
  usePersonLabels: () => ({ staffName: () => '' }),
}));

const mountWith = (): void => {
  useProjectRelationships(ref({ id: 'prj_1', name: 'Launch' } as Project));
};

describe('useProjectRelationships', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    ensureLoaded.mockReset().mockResolvedValue();
    hasAccess.mockReset();
  });

  it('loads the CRM for staff who can view it', () => {
    hasAccess.mockImplementation((page, action) => page === 'crm' && action === 'view');

    mountWith();

    expect(ensureLoaded).toHaveBeenCalledTimes(1);
  });

  it('does not load the CRM for staff without CRM access', () => {
    hasAccess.mockReturnValue(false);

    mountWith();

    expect(ensureLoaded).not.toHaveBeenCalled();
  });
});
