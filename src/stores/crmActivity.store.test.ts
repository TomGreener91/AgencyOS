import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as service from '@/services/crmActivity.service';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import type { ActionItem, Engagement } from '@/types';

vi.mock('@/services/crmActivity.service', () => ({
  fetchTimelinePage: vi.fn(),
  countTimeline: vi.fn(),
  countOpenOverdueActions: vi.fn(),
  fetchTouchpoint: vi.fn(),
  fetchAction: vi.fn(),
  fetchActionsForTouchpoints: vi.fn(),
}));

const touchpoint = (id: string, stakeholderIds: string[]): Engagement => ({
  id,
  clientId: 'uk',
  date: '2026-11-20',
  subject: 'Catch-up',
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds,
  projectIds: [],
  links: [],
});

const action = (id: string, touchpointId: string): ActionItem => ({
  id,
  text: id,
  dueDate: '2026-12-01',
  ownerId: 'st_1',
  stakeholderIds: ['p1'],
  touchpointId,
  createdAt: '2026-11-01T00:00:00.000Z',
  createdBy: 'st_1',
});

const emptySet = {
  engagements: [],
  deleteEngagementIds: [],
  actions: [],
  deleteActionIds: [],
  levelHistory: [],
};

const person = { kind: 'person', id: 'p1' } as const;

describe('crmActivity store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(service.fetchTimelinePage).mockReset();
    vi.mocked(service.fetchActionsForTouchpoints).mockReset();
    vi.mocked(service.fetchTimelinePage).mockResolvedValue({ items: [touchpoint('t1', ['p1'])] });
  });

  it('serves a page from cache with the same version', async () => {
    const store = useCrmActivityStore();
    await store.timelinePage(person, 0, undefined, 1);
    const page = await store.timelinePage(person, 0, undefined, 1);
    expect(page.items.map((e) => e.id)).toEqual(['t1']);
    expect(service.fetchTimelinePage).toHaveBeenCalledTimes(1);
  });

  it('refetches when the version changes', async () => {
    const store = useCrmActivityStore();
    await store.timelinePage(person, 0, undefined, 1);
    await store.timelinePage(person, 0, undefined, 2);
    expect(service.fetchTimelinePage).toHaveBeenCalledTimes(2);
  });

  it("noteWriteSet drops the subject's pages", async () => {
    const store = useCrmActivityStore();
    const other = { kind: 'person', id: 'p2' } as const;
    await store.timelinePage(person, 0, undefined, 1);
    await store.timelinePage(other, 0, undefined, 1);
    store.noteWriteSet({ ...emptySet, engagements: [touchpoint('t2', ['p1'])] });
    await store.timelinePage(person, 0, undefined, 1);
    await store.timelinePage(other, 0, undefined, 1);
    expect(service.fetchTimelinePage).toHaveBeenCalledTimes(3);
    expect(store.revision).toBe(1);
  });

  it('actionsFor fetches only uncached ids', async () => {
    const store = useCrmActivityStore();
    vi.mocked(service.fetchActionsForTouchpoints)
      .mockResolvedValueOnce([action('a1', 't1')])
      .mockResolvedValueOnce([action('a2', 't2')]);
    await store.actionsFor(['t1']);
    const all = await store.actionsFor(['t1', 't2']);
    expect(vi.mocked(service.fetchActionsForTouchpoints).mock.calls).toEqual([[['t1']], [['t2']]]);
    expect(all.map((a) => a.id)).toEqual(['a1', 'a2']);
  });

  it('noteWriteSet patches cached action lists', async () => {
    const store = useCrmActivityStore();
    vi.mocked(service.fetchActionsForTouchpoints).mockResolvedValueOnce([
      action('a1', 't1'),
      action('a2', 't1'),
    ]);
    await store.actionsFor(['t1']);
    store.noteWriteSet({
      ...emptySet,
      actions: [{ ...action('a3', 't1'), dueDate: '2026-11-30' }],
      deleteActionIds: ['a2'],
    });
    const list = await store.actionsFor(['t1']);
    expect(list.map((a) => a.id)).toEqual(['a3', 'a1']);
    expect(service.fetchActionsForTouchpoints).toHaveBeenCalledTimes(1);
  });
});
