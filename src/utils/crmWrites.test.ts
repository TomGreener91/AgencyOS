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
  const base = { existingActions: [] as ActionItem[], changedBy: 'st_1', now, newId };

  it('stamps updatedAt on an edit and creation fields on a new touchpoint', () => {
    const prev = t('2026-11-15', ['p1'], 'tp');
    expect(planTouchpointSave({ ...base, prev, next: prev }).engagements[0].updatedAt).toBe(now);
    const created = planTouchpointSave({
      ...base,
      changedBy: 'st_2',
      next: t('2026-11-26', ['p1'], 'new'),
    });
    expect(created.engagements[0]).toMatchObject({ createdAt: now, createdBy: 'st_2' });
  });

  it('creates several actions linked to the touchpoint, its unit and its people', () => {
    const set = planTouchpointSave({
      ...base,
      next: t('2026-11-26', ['p1', 'p2'], 'tp'),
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
  });

  it('edit deletes only the dropped drafts of this touchpoint', () => {
    const prev = t('2026-11-20', ['p1'], 'tp');
    const kept = action('a1', '2026-12-01', {
      touchpointId: 'tp',
      completedAt: '2026-11-25T10:00:00.000Z',
    });
    const dropped = action('a2', '2026-12-05', { touchpointId: 'tp' });
    const otherTouchpoint = action('a3', '2026-12-05', { touchpointId: 'other' });
    const set = planTouchpointSave({
      ...base,
      prev,
      next: prev,
      existingActions: [kept, dropped, otherTouchpoint],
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
  });

  it('re-links existing actions when people change', () => {
    const prev = t('2026-11-20', ['p1'], 'tp');
    const linked = action('a1', '2026-12-01', { touchpointId: 'tp', clientId: 'uk' });
    const input = { ...base, prev, existingActions: [linked] };
    expect(planTouchpointSave({ ...input, next: prev }).actions).toEqual([]);
    const set = planTouchpointSave({ ...input, next: { ...prev, stakeholderIds: ['p1', 'p2'] } });
    expect(set.deleteActionIds).toEqual([]);
    expect(set.actions).toEqual([
      expect.objectContaining({ id: 'a1', stakeholderIds: ['p1', 'p2'], updatedAt: now }),
    ]);
  });

  it('never plans people in the write set', () => {
    const set = planTouchpointSave({ ...base, next: t('2026-11-26', ['p1'], 'tp') });
    expect(Object.keys(set).sort()).toEqual([
      'actions',
      'deleteActionIds',
      'deleteEngagementIds',
      'engagements',
      'levelHistory',
    ]);
  });
});

describe('planTouchpointDelete', () => {
  it('delete removes the touchpoint and its existing actions', () => {
    const latest = t('2026-11-20', ['p1'], 'latest');
    const set = planTouchpointDelete({
      prev: latest,
      existingActions: [
        action('a1', '2026-12-01', { touchpointId: 'latest' }),
        action('a2', '2026-12-09'),
      ],
    });
    expect(set.deleteEngagementIds).toEqual(['latest']);
    expect(set.deleteActionIds).toEqual(['a1']);
  });
});

describe('planActionSave', () => {
  it('action save keeps open in step with completedAt', () => {
    const open = action('a1', '2026-12-01');
    const completed = planActionSave({ prev: open, next: { ...open, completedAt: now }, now });
    expect(completed.actions[0]).toMatchObject({ completedAt: now, updatedAt: now, open: false });
    const reopened = planActionSave({ prev: open, next: open, now });
    expect(reopened.actions[0].open).toBe(true);
  });

  it('leaves a new action without updatedAt', () => {
    const set = planActionSave({ next: action('a9', '2026-12-03'), now });
    expect(set.actions[0]).toMatchObject({ id: 'a9', open: true });
    expect(set.actions[0].updatedAt).toBeUndefined();
  });
});

describe('client-written flags', () => {
  const base = { existingActions: [] as ActionItem[], changedBy: 'st_1', now, newId };
  it('sets open on every action from its completion', () => {
    const set = planTouchpointSave({
      ...base,
      next: t('2026-11-26', ['p1'], 'tp'),
      actionDrafts: [
        { text: 'Send deck', dueDate: '2026-12-01', ownerId: 'st_1' },
        { text: 'Done one', dueDate: '2026-12-02', ownerId: 'st_1', completedAt: now },
      ],
    });
    expect(set.actions.map((a) => a.open)).toEqual([true, false]);
  });
  it('sets completedOnTime from completion against the due date', () => {
    const due = '2026-12-02';
    const cases: Array<[string, string | undefined, boolean]> = [
      ['early', '2026-12-01T09:00:00.000Z', true],
      ['same day', '2026-12-02T23:00:00.000Z', true],
      ['late', '2026-12-03T08:00:00.000Z', false],
      ['open', undefined, false],
    ];
    for (const [name, completedAt, expected] of cases) {
      const next = action(name, due, completedAt ? { completedAt } : {});
      expect(planActionSave({ next, now }).actions[0].completedOnTime, name).toBe(expected);
    }
  });
  it('records answered and multi-valued fields on the saved touchpoint', () => {
    const set = planTouchpointSave({
      ...base,
      next: { ...t('2026-11-26', ['p1'], 'tp'), fields: { f1: ['a', 'b'], f2: [] } },
    });
    expect(set.engagements[0]).toMatchObject({
      answeredFieldIds: ['f1'],
      multiValuedFieldIds: ['f1'],
    });
  });
});

describe('planActionDelete', () => {
  it('deletes the action', () =>
    expect(planActionDelete({ prev: action('a1', '2026-12-01') }).deleteActionIds).toEqual(['a1']));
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
