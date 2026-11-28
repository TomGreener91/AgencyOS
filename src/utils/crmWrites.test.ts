import { describe, expect, it } from 'vitest';
import type { Engagement, NextStep, Stakeholder } from '@/types';
import {
  deriveStakeholderActivity,
  planStakeholderSave,
  planTouchpointDelete,
  planTouchpointSave,
} from '@/utils/crmWrites';

let seq = 0;
const t = (
  date: string,
  stakeholderIds: string[],
  nextStep?: NextStep,
  id?: string,
): Engagement => ({
  id: id ?? `e${(seq += 1)}`,
  clientId: 'uk',
  date,
  subject: 'Catch-up',
  notes: 'Notes',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds,
  projectIds: [],
  levelChanges: [],
  links: [],
  ...(nextStep ? { nextStep } : {}),
});

const step = (dueDate: string, completed = false): NextStep => ({
  text: 'Follow up',
  dueDate,
  ownerId: 'st_1',
  ...(completed ? { completedAt: '2026-11-21T09:00:00.000Z' } : {}),
});

const person = (id: string, overrides: Partial<Stakeholder> = {}): Stakeholder => ({
  id,
  fullName: id,
  clientId: 'uk',
  isMainContact: false,
  jobTitle: 'Head of Water',
  sectorIds: [],
  supportingOwnerIds: [],
  tagIds: [],
  connections: [],
  playbook: {},
  links: [],
  roleHistory: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  createdBy: 'st_1',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const now = '2026-11-27T12:00:00.000Z';
let idSeq = 0;
const newId = (): string => `id${(idSeq += 1)}`;

describe('deriveStakeholderActivity', () => {
  it('takes the latest touchpoint and earliest open next step', () =>
    expect(
      deriveStakeholderActivity('p1', [
        t('2026-11-01', ['p1'], step('2026-12-10')),
        t('2026-11-20', ['p1'], step('2026-12-01', true)),
        t('2026-11-25', ['p2']),
      ]),
    ).toEqual({ lastTouchpointAt: '2026-11-20', nextStepDueAt: '2026-12-10' }));
  it('returns nothing for people never touched', () =>
    expect(deriveStakeholderActivity('p9', [t('2026-11-01', ['p1'])])).toEqual({}));
});

describe('planTouchpointSave', () => {
  it('recomputes people removed from an edited touchpoint', () => {
    const older = t('2026-10-01', ['p2']);
    const prev = t('2026-11-15', ['p1', 'p2'], undefined, 'tp');
    const stakeholders = new Map([
      ['p1', person('p1', { lastTouchpointAt: '2026-11-15' })],
      ['p2', person('p2', { lastTouchpointAt: '2026-11-15' })],
    ]);
    const set = planTouchpointSave({
      prev,
      next: { ...prev, stakeholderIds: ['p1'] },
      engagements: [older, prev],
      stakeholders,
      changedBy: 'st_1',
      now,
      newId,
    });
    expect(set.engagements.map((e) => e.id)).toEqual(['tp']);
    expect(set.engagements[0].updatedAt).toBe(now);
    expect(set.stakeholders.map((s) => s.id)).toEqual(['p2']);
    expect(set.stakeholders[0].lastTouchpointAt).toBe('2026-10-01');
  });

  it('stamps creation fields on new touchpoints', () => {
    const next = t('2026-11-26', ['p1'], undefined, 'new');
    const set = planTouchpointSave({
      next,
      engagements: [],
      stakeholders: new Map([['p1', person('p1')]]),
      changedBy: 'st_2',
      now,
      newId,
    });
    expect(set.engagements[0]).toMatchObject({ createdAt: now, createdBy: 'st_2' });
    expect(set.stakeholders[0].lastTouchpointAt).toBe('2026-11-26');
  });

  it('applies a new relationship level change once', () => {
    const stakeholders = new Map([['p1', person('p1', { relationshipLevel: 1 })]]);
    const withStage: Engagement = {
      ...t('2026-11-26', ['p1'], undefined, 'tp2'),
      levelChanges: [{ stakeholderId: 'p1', from: 1, to: 3 }],
    };
    const first = planTouchpointSave({
      next: withStage,
      engagements: [],
      stakeholders,
      changedBy: 'st_1',
      now,
      newId,
    });
    expect(first.levelHistory).toHaveLength(1);
    expect(first.levelHistory[0]).toMatchObject({
      subjectType: 'stakeholder',
      subjectId: 'p1',
      level: 'relationship',
      from: 1,
      to: 3,
      touchpointId: 'tp2',
      changedBy: 'st_1',
    });
    expect(first.stakeholders[0].relationshipLevel).toBe(3);

    const again = planTouchpointSave({
      prev: withStage,
      next: { ...withStage, subject: 'x' },
      engagements: [withStage],
      stakeholders: new Map([['p1', first.stakeholders[0]]]),
      changedBy: 'st_1',
      now,
      newId,
    });
    expect(again.levelHistory).toHaveLength(0);
  });

  it('drops level changes for people no longer on the touchpoint', () => {
    const stakeholders = new Map([
      ['p1', person('p1', { relationshipLevel: 1 })],
      ['p2', person('p2', { relationshipLevel: 1 })],
    ]);
    const set = planTouchpointSave({
      next: {
        ...t('2026-11-26', ['p1'], undefined, 'tp3'),
        levelChanges: [
          { stakeholderId: 'p1', from: 1, to: 2 },
          { stakeholderId: 'p2', from: 1, to: 2 },
        ],
      },
      engagements: [],
      stakeholders,
      changedBy: 'st_1',
      now,
      newId,
    });
    expect(set.levelHistory.map((h) => h.subjectId)).toEqual(['p1']);
    expect(set.engagements[0].levelChanges?.map((c) => c.stakeholderId)).toEqual(['p1']);
    expect(set.stakeholders.map((s) => s.id)).toEqual(['p1']);
  });
});

describe('planTouchpointDelete', () => {
  it('falls back to the previous touchpoint', () => {
    const older = t('2026-10-01', ['p1']);
    const latest = t('2026-11-20', ['p1'], undefined, 'latest');
    const set = planTouchpointDelete({
      prev: latest,
      engagements: [older, latest],
      stakeholders: new Map([['p1', person('p1', { lastTouchpointAt: '2026-11-20' })]]),
    });
    expect(set.deleteEngagementIds).toEqual(['latest']);
    expect(set.engagements).toEqual([]);
    expect(set.stakeholders[0].lastTouchpointAt).toBe('2026-10-01');
  });
});

describe('planStakeholderSave', () => {
  const p = person('p1');
  it('records role history on a unit move', () =>
    expect(planStakeholderSave(p, { ...p, clientId: 'water' }, now).roleHistory).toEqual([
      { clientId: 'uk', jobTitle: 'Head of Water', until: now },
    ]));
  it('records role history on a title change', () =>
    expect(planStakeholderSave(p, { ...p, jobTitle: 'Director' }, now).roleHistory).toHaveLength(
      1,
    ));
  it('leaves role history alone for other edits', () =>
    expect(planStakeholderSave(p, { ...p, phone: '1' }, now).roleHistory).toEqual([]));
  it('stamps updatedAt', () => expect(planStakeholderSave(p, { ...p }, now).updatedAt).toBe(now));
});
