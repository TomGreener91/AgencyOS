import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { ActionItem, Stakeholder } from '@/types';
import { myReminders } from '@/utils/reminders';

const now = new Date(2026, 10, 27, 10);

const person = (id: string, extra: Partial<Stakeholder>): Stakeholder =>
  ({ id, fullName: id, archived: false, ...extra }) as Stakeholder;

const action = (
  id: string,
  dueDate: string,
  ownerId: string,
  completedAt?: string,
): ActionItem => ({
  id,
  text: `Step ${id}`,
  dueDate,
  ownerId,
  stakeholderIds: [],
  createdAt: '',
  createdBy: '',
  ...(completedAt ? { completedAt } : {}),
});

const data = {
  settings: DEFAULT_CRM_SETTINGS,
  stakeholders: [
    person('p1', { ownerId: 'st_1', lastTouchpointAt: '2026-11-20' }),
    person('p2', { ownerId: 'st_1', lastTouchpointAt: '2026-08-01' }),
    person('p9', { ownerId: 'st_1' }),
    person('p5', { ownerId: 'st_1', archived: true }),
    person('p6', { ownerId: 'st_2' }),
  ],
  actions: [
    action('a2', '2026-11-20', 'st_1'),
    action('a1', '2026-11-10', 'st_1'),
    action('a3', '2026-11-27', 'st_1'),
    action('a4', '2026-11-01', 'st_1', '2026-11-02T10:00:00.000Z'),
    action('a5', '2026-11-01', 'st_2'),
  ],
};

describe('myReminders', () => {
  const reminders = myReminders('st_1', data, now);
  it('lists my overdue, open actions oldest first', () =>
    expect(reminders.flatMap((r) => (r.kind === 'action' ? [r.id] : []))).toEqual(['a1', 'a2']));
  it('lists my inactive people, never-touched first', () =>
    expect(reminders.flatMap((r) => (r.kind === 'inactive' ? [r.stakeholderId] : []))).toEqual([
      'p9',
      'p2',
    ]));
  it('puts actions before inactive people', () =>
    expect(reminders.map((r) => r.kind)).toEqual(['action', 'action', 'inactive', 'inactive']));
  it('ignores archived people, completed actions and other people’s items', () => {
    const ids = reminders.map((r) => (r.kind === 'inactive' ? r.stakeholderId : r.id));
    expect(ids).not.toContain('p5');
    expect(ids).not.toContain('p6');
    expect(ids).not.toContain('a4');
    expect(ids).not.toContain('a5');
  });
});
