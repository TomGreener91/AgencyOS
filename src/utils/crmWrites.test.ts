import { describe, expect, it } from 'vitest';
import type { ActionItem, Engagement, Stakeholder } from '@/types';
import {
  deriveStakeholderActivity,
  planActionDelete,
  planActionSave,
  planStakeholderSave,
  planTouchpointDelete,
  planTouchpointSave,
} from '@/utils/crmWrites';

let seq = 0;
const t = (date: string, stakeholderIds: string[], id?: string): Engagement => ({
  id: id ?? `e${(seq += 1)}`,
  clientId: 'uk',
  date,
  subject: 'Catch-up',
  notes: 'Notes',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds,
  projectIds: [],
  links: [],
});

const action = (id: string, dueDate: string, extra: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: `Action ${id}`,
  dueDate,
  ownerId: 'st_1',
  stakeholderIds: ['p1'],
  createdAt: '2026-11-01T09:00:00.000Z',
  createdBy: 'st_1',
  ...extra,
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
  it('takes the latest touchpoint and the earliest open action involving the person', () =>
    expect(
      deriveStakeholderActivity(
        'p1',
        [t('2026-11-01', ['p1']), t('2026-11-20', ['p1']), t('2026-11-25', ['p2'])],
        [
          action('a1', '2026-12-10'),
          action('a2', '2026-12-01', { completedAt: '2026-11-21T09:00:00.000Z' }),
          action('a3', '2026-11-30', { stakeholderIds: ['p2'] }),
        ],
      ),
    ).toEqual({ lastTouchpointAt: '2026-11-20', nextStepDueAt: '2026-12-10' }));
  it('returns nothing for people never touched', () =>
    expect(deriveStakeholderActivity('p9', [t('2026-11-01', ['p1'])], [])).toEqual({}));
});

describe('planTouchpointSave', () => {
  const base = {
    actions: [] as ActionItem[],
    actionDrafts: [],
    changedBy: 'st_1',
    now,
    newId,
  };

  it('recomputes people removed from an edited touchpoint', () => {
    const older = t('2026-10-01', ['p2']);
    const prev = t('2026-11-15', ['p1', 'p2'], 'tp');
    const set = planTouchpointSave({
      ...base,
      prev,
      next: { ...prev, stakeholderIds: ['p1'] },
      engagements: [older, prev],
      stakeholders: new Map([
        ['p1', person('p1', { lastTouchpointAt: '2026-11-15' })],
        ['p2', person('p2', { lastTouchpointAt: '2026-11-15' })],
      ]),
    });
    expect(set.engagements.map((e) => e.id)).toEqual(['tp']);
    expect(set.engagements[0].updatedAt).toBe(now);
    expect(set.stakeholders.map((s) => s.id)).toEqual(['p2']);
    expect(set.stakeholders[0].lastTouchpointAt).toBe('2026-10-01');
  });

  it('stamps creation fields on new touchpoints', () => {
    const set = planTouchpointSave({
      ...base,
      changedBy: 'st_2',
      next: t('2026-11-26', ['p1'], 'new'),
      engagements: [],
      stakeholders: new Map([['p1', person('p1')]]),
    });
    expect(set.engagements[0]).toMatchObject({ createdAt: now, createdBy: 'st_2' });
    expect(set.stakeholders[0].lastTouchpointAt).toBe('2026-11-26');
  });

  it('creates several actions linked to the touchpoint, its unit and its people', () => {
    const set = planTouchpointSave({
      ...base,
      next: t('2026-11-26', ['p1', 'p2'], 'tp'),
      engagements: [],
      stakeholders: new Map([
        ['p1', person('p1')],
        ['p2', person('p2')],
      ]),
      actionDrafts: [
        { text: 'Send deck', dueDate: '2026-12-01', ownerId: 'st_1' },
        { text: 'Book workshop', dueDate: '2026-12-08', ownerId: 'st_2' },
        { text: '   ', dueDate: '', ownerId: '' },
      ],
    });
    expect(set.actions.map((a) => [a.text, a.touchpointId, a.clientId, a.stakeholderIds])).toEqual([
      ['Send deck', 'tp', 'uk', ['p1', 'p2']],
      ['Book workshop', 'tp', 'uk', ['p1', 'p2']],
    ]);
    expect(set.actions[0]).toMatchObject({ createdAt: now, createdBy: 'st_1' });
    expect(set.stakeholders.find((s) => s.id === 'p2')?.nextStepDueAt).toBe('2026-12-01');
  });

  it('updates kept actions, keeps their history and deletes removed ones', () => {
    const prev = t('2026-11-20', ['p1'], 'tp');
    const kept = action('a1', '2026-12-01', {
      touchpointId: 'tp',
      completedAt: '2026-11-25T10:00:00.000Z',
    });
    const dropped = action('a2', '2026-12-05', { touchpointId: 'tp' });
    const set = planTouchpointSave({
      ...base,
      prev,
      next: prev,
      engagements: [prev],
      actions: [kept, dropped],
      stakeholders: new Map([['p1', person('p1', { nextStepDueAt: '2026-12-05' })]]),
      actionDrafts: [
        {
          id: 'a1',
          text: 'Send revised deck',
          dueDate: '2026-12-01',
          ownerId: 'st_1',
          completedAt: kept.completedAt,
        },
      ],
    });
    expect(set.actions).toEqual([
      expect.objectContaining({
        id: 'a1',
        text: 'Send revised deck',
        createdAt: kept.createdAt,
        completedAt: kept.completedAt,
        updatedAt: now,
      }),
    ]);
    expect(set.deleteActionIds).toEqual(['a2']);
    expect(set.stakeholders[0].nextStepDueAt).toBeUndefined();
  });

  it('keeps existing actions when no drafts are given, re-linking them to the touchpoint’s people', () => {
    const prev = t('2026-11-20', ['p1'], 'tp');
    const linked = action('a1', '2026-12-01', { touchpointId: 'tp', clientId: 'uk' });
    const input = {
      ...base,
      actionDrafts: undefined,
      prev,
      engagements: [prev],
      actions: [linked],
      stakeholders: new Map([
        ['p1', person('p1')],
        ['p2', person('p2')],
      ]),
    };
    expect(planTouchpointSave({ ...input, next: prev }).actions).toEqual([]);
    const set = planTouchpointSave({ ...input, next: { ...prev, stakeholderIds: ['p1', 'p2'] } });
    expect(set.deleteActionIds).toEqual([]);
    expect(set.actions).toEqual([
      expect.objectContaining({ id: 'a1', stakeholderIds: ['p1', 'p2'], updatedAt: now }),
    ]);
  });
});

describe('planTouchpointDelete', () => {
  it('falls back to the previous touchpoint and deletes the touchpoint’s actions', () => {
    const older = t('2026-10-01', ['p1']);
    const latest = t('2026-11-20', ['p1'], 'latest');
    const set = planTouchpointDelete({
      prev: latest,
      engagements: [older, latest],
      actions: [action('a1', '2026-12-01', { touchpointId: 'latest' }), action('a2', '2026-12-09')],
      stakeholders: new Map([
        ['p1', person('p1', { lastTouchpointAt: '2026-11-20', nextStepDueAt: '2026-12-01' })],
      ]),
    });
    expect(set.deleteEngagementIds).toEqual(['latest']);
    expect(set.deleteActionIds).toEqual(['a1']);
    expect(set.stakeholders[0]).toMatchObject({
      lastTouchpointAt: '2026-10-01',
      nextStepDueAt: '2026-12-09',
    });
  });
});

describe('planActionSave', () => {
  it('saves a standalone action and refreshes the people it involves', () => {
    const set = planActionSave({
      next: action('a9', '2026-12-03', { stakeholderIds: ['p1'] }),
      actions: [],
      engagements: [],
      stakeholders: new Map([['p1', person('p1')]]),
      now,
    });
    expect(set.actions[0]).toMatchObject({ id: 'a9' });
    expect(set.stakeholders[0].nextStepDueAt).toBe('2026-12-03');
  });
  it('clears a person’s next due date when their last open action is completed', () => {
    const open = action('a1', '2026-12-01');
    const set = planActionSave({
      prev: open,
      next: { ...open, completedAt: now },
      actions: [open],
      engagements: [],
      stakeholders: new Map([['p1', person('p1', { nextStepDueAt: '2026-12-01' })]]),
      now,
    });
    expect(set.actions[0]).toMatchObject({ completedAt: now, updatedAt: now });
    expect(set.stakeholders[0].nextStepDueAt).toBeUndefined();
  });
});

describe('client-written flags', () => {
  const base = { actions: [] as ActionItem[], changedBy: 'st_1', now, newId };
  it('sets open on every action from its completion', () => {
    const set = planTouchpointSave({
      ...base,
      next: t('2026-11-26', ['p1'], 'tp'),
      engagements: [],
      stakeholders: new Map([['p1', person('p1')]]),
      actionDrafts: [
        { text: 'Send deck', dueDate: '2026-12-01', ownerId: 'st_1' },
        { text: 'Done one', dueDate: '2026-12-02', ownerId: 'st_1', completedAt: now },
      ],
    });
    expect(set.actions.map((a) => a.open)).toEqual([true, false]);
  });
  it('sets open on a completed standalone action', () => {
    const set = planActionSave({
      next: action('a9', '2026-12-03', { completedAt: now }),
      actions: [],
      engagements: [],
      stakeholders: new Map(),
      now,
    });
    expect(set.actions[0].open).toBe(false);
  });
  it('records answered and multi-valued fields on the saved touchpoint', () => {
    const set = planTouchpointSave({
      ...base,
      next: { ...t('2026-11-26', ['p1'], 'tp'), fields: { f1: ['a', 'b'], f2: [] } },
      engagements: [],
      stakeholders: new Map([['p1', person('p1')]]),
    });
    expect(set.engagements[0]).toMatchObject({
      answeredFieldIds: ['f1'],
      multiValuedFieldIds: ['f1'],
    });
  });
});

describe('planActionDelete', () => {
  it('deletes the action and refreshes its people', () => {
    const open = action('a1', '2026-12-01');
    const set = planActionDelete({
      prev: open,
      actions: [open],
      engagements: [],
      stakeholders: new Map([['p1', person('p1', { nextStepDueAt: '2026-12-01' })]]),
    });
    expect(set.deleteActionIds).toEqual(['a1']);
    expect(set.stakeholders[0].nextStepDueAt).toBeUndefined();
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
