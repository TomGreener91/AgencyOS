import { describe, expect, it } from 'vitest';
import type { Engagement, NextStep, Stakeholder } from '@/types';
import {
  deriveStakeholderActivity,
  planStageChange,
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
  opportunityIds: [],
  stageChanges: [],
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

  it('applies a new stage change once', () => {
    const stakeholders = new Map([['p1', person('p1', { journeyStageId: 'contacted' })]]);
    const withStage: Engagement = {
      ...t('2026-11-26', ['p1'], undefined, 'tp2'),
      stageChanges: [{ stakeholderId: 'p1', fromStageId: 'contacted', toStageId: 'met' }],
    };
    const first = planTouchpointSave({
      next: withStage,
      engagements: [],
      stakeholders,
      changedBy: 'st_1',
      now,
      newId,
    });
    expect(first.stageHistory).toHaveLength(1);
    expect(first.stageHistory[0]).toMatchObject({
      stakeholderId: 'p1',
      fromStageId: 'contacted',
      toStageId: 'met',
      touchpointId: 'tp2',
      changedBy: 'st_1',
    });
    expect(first.stakeholders[0].journeyStageId).toBe('met');

    const again = planTouchpointSave({
      prev: withStage,
      next: { ...withStage, subject: 'x' },
      engagements: [withStage],
      stakeholders: new Map([['p1', first.stakeholders[0]]]),
      changedBy: 'st_1',
      now,
      newId,
    });
    expect(again.stageHistory).toHaveLength(0);
  });

  it('drops stage changes for people no longer on the touchpoint', () => {
    const stakeholders = new Map([
      ['p1', person('p1', { journeyStageId: 'contacted' })],
      ['p2', person('p2', { journeyStageId: 'contacted' })],
    ]);
    const set = planTouchpointSave({
      next: {
        ...t('2026-11-26', ['p1'], undefined, 'tp3'),
        stageChanges: [
          { stakeholderId: 'p1', fromStageId: 'contacted', toStageId: 'met' },
          { stakeholderId: 'p2', fromStageId: 'contacted', toStageId: 'met' },
        ],
      },
      engagements: [],
      stakeholders,
      changedBy: 'st_1',
      now,
      newId,
    });
    expect(set.stageHistory.map((h) => h.stakeholderId)).toEqual(['p1']);
    expect(set.engagements[0].stageChanges?.map((c) => c.stakeholderId)).toEqual(['p1']);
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

describe('planStageChange', () => {
  const meta = { changedBy: 'st_1', now, newId };
  it('ignores a change to the current stage', () =>
    expect(planStageChange(person('p1', { journeyStageId: 'met' }), 'met', meta)).toBeNull());
  it('records the transition', () => {
    const result = planStageChange(person('p1', { journeyStageId: 'met' }), 'engaged', meta);
    expect(result?.stakeholder.journeyStageId).toBe('engaged');
    expect(result?.entry).toMatchObject({
      fromStageId: 'met',
      toStageId: 'engaged',
      changedAt: now,
    });
  });
});
