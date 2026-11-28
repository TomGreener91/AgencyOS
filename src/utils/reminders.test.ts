import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import { proj } from '@/test/crmFixtures';
import type { Engagement, Stakeholder } from '@/types';
import { myReminders } from '@/utils/reminders';

const now = new Date(2026, 10, 27, 10);

const person = (id: string, extra: Partial<Stakeholder>): Stakeholder =>
  ({ id, fullName: id, archived: false, ...extra }) as Stakeholder;

const tp = (id: string, dueDate: string, ownerId: string, completedAt?: string): Engagement => ({
  id,
  clientId: 'c',
  date: '2026-11-01',
  subject: id,
  notes: '',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  nextStep: { text: `Step ${id}`, dueDate, ownerId, ...(completedAt ? { completedAt } : {}) },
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
  engagements: [
    tp('t1', '2026-11-10', 'st_1'),
    tp('t2', '2026-11-27', 'st_1'),
    tp('t3', '2026-11-01', 'st_1', '2026-11-02T10:00:00.000Z'),
    tp('t4', '2026-11-01', 'st_2'),
  ],
  projects: [
    proj({ id: 'o2', nextStep: { text: 'Chase', dueDate: '2026-11-20', ownerId: 'st_1' } }),
    proj({
      id: 'o3',
      nextStep: {
        text: 'Old',
        dueDate: '2026-11-01',
        ownerId: 'st_1',
        completedAt: '2026-11-02T10:00:00.000Z',
      },
    }),
  ],
};

describe('myReminders', () => {
  const reminders = myReminders('st_1', data, now);
  it('lists my overdue, incomplete next steps oldest first', () =>
    expect(reminders.flatMap((r) => (r.kind === 'next_step' ? [r.id] : []))).toEqual(['t1', 'o2']));
  it('lists my inactive people, never-touched first', () =>
    expect(reminders.flatMap((r) => (r.kind === 'inactive' ? [r.stakeholderId] : []))).toEqual([
      'p9',
      'p2',
    ]));
  it('puts next steps before inactive people', () =>
    expect(reminders.map((r) => r.kind)).toEqual([
      'next_step',
      'next_step',
      'inactive',
      'inactive',
    ]));
  it('ignores archived people, completed steps and other people’s items', () => {
    const ids = reminders.map((r) => (r.kind === 'inactive' ? r.stakeholderId : r.id));
    expect(ids).not.toContain('p5');
    expect(ids).not.toContain('p6');
    expect(ids).not.toContain('t4');
    expect(ids).not.toContain('o3');
  });
});
