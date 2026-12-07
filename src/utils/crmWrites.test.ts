import { describe, expect, it } from 'vitest';
import type { ActionItem, Touchpoint } from '@/types';
import {
  derivePersonDates,
  planActionDelete,
  planActionSave,
  planTouchpointDelete,
  planTouchpointSave,
} from '@/utils/crmWrites';

let seq = 0;
const t = (date: string, personIds: string[], id?: string): Touchpoint => ({
  id: id ?? `e${(seq += 1)}`,
  organisationId: 'uk',
  date,
  subject: 'Catch-up',
  notes: 'Notes',
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  personIds,
  projectIds: [],
  links: [],
});

const action = (id: string, dueDate: string, extra: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: `Action ${id}`,
  dueDate,
  ownerId: 'st_1',
  personIds: ['p1'],
  createdAt: '2026-11-01T09:00:00.000Z',
  createdBy: 'st_1',
  ...extra,
});

const now = '2026-11-27T12:00:00.000Z';
let idSeq = 0;
const newId = (): string => `id${(idSeq += 1)}`;

describe('derivePersonDates', () => {
  it('takes the latest touchpoint and the earliest open action involving the person', () =>
    expect(
      derivePersonDates(
        'p1',
        [t('2026-11-01', ['p1']), t('2026-11-20', ['p1']), t('2026-11-25', ['p2'])],
        [
          action('a1', '2026-12-10'),
          action('a2', '2026-12-01', { completedAt: '2026-11-21T09:00:00.000Z' }),
          action('a3', '2026-11-30', { personIds: ['p2'] }),
        ],
      ),
    ).toEqual({ lastTouchpointAt: '2026-11-20', nextStepDueAt: '2026-12-10' }));
  it('returns nothing for people never touched', () =>
    expect(derivePersonDates('p9', [t('2026-11-01', ['p1'])], [])).toEqual({}));
});

describe('planTouchpointSave', () => {
  const base = { existingActions: [] as ActionItem[], changedBy: 'st_1', now, newId };

  it('stamps updatedAt on an edit and creation fields on a new touchpoint', () => {
    const prev = t('2026-11-15', ['p1'], 'tp');
    expect(planTouchpointSave({ ...base, prev, next: prev }).touchpoints[0].updatedAt).toBe(now);
    const created = planTouchpointSave({
      ...base,
      changedBy: 'st_2',
      next: t('2026-11-26', ['p1'], 'new'),
    });
    expect(created.touchpoints[0]).toMatchObject({ createdAt: now, createdBy: 'st_2' });
  });

  it('creates several actions linked to the touchpoint and its unit, starting with its people', () => {
    const set = planTouchpointSave({
      ...base,
      next: t('2026-11-26', ['p1', 'p2'], 'tp'),
      actionDrafts: [
        { text: 'Send deck', dueDate: '2026-12-01', ownerId: 'st_1' },
        { text: 'Book workshop', dueDate: '2026-12-08', ownerId: 'st_2' },
        { text: '   ', dueDate: '', ownerId: '' },
      ],
    });
    expect(set.actions.map((a) => [a.text, a.touchpointId, a.organisationId, a.personIds])).toEqual(
      [
        ['Send deck', 'tp', 'uk', ['p1', 'p2']],
        ['Book workshop', 'tp', 'uk', ['p1', 'p2']],
      ],
    );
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
        { text: 'Call Sam', dueDate: '2026-12-09', ownerId: 'st_1' },
      ],
    });
    expect(set.actions).toEqual([
      expect.objectContaining({
        id: 'a1',
        text: 'Send revised deck',
        personIds: kept.personIds,
        createdAt: kept.createdAt,
        completedAt: kept.completedAt,
        updatedAt: now,
      }),
      expect.objectContaining({ text: 'Call Sam', personIds: ['p1'] }),
    ]);
    expect(set.deleteActionIds).toEqual(['a2']);
  });

  it('moves existing actions with the organisation but keeps their own people', () => {
    const prev = t('2026-11-20', ['p1'], 'tp');
    const linked = action('a1', '2026-12-01', {
      touchpointId: 'tp',
      organisationId: 'uk',
      personIds: ['p3'],
    });
    const input = { ...base, prev, existingActions: [linked] };
    expect(
      planTouchpointSave({ ...input, next: { ...prev, personIds: ['p1', 'p2'] } }).actions,
    ).toEqual([]);
    const set = planTouchpointSave({ ...input, next: { ...prev, organisationId: 'riv' } });
    expect(set.deleteActionIds).toEqual([]);
    expect(set.actions).toEqual([
      expect.objectContaining({
        id: 'a1',
        organisationId: 'riv',
        personIds: ['p3'],
        updatedAt: now,
      }),
    ]);
  });

  it('never plans people in the write set', () => {
    const set = planTouchpointSave({ ...base, next: t('2026-11-26', ['p1'], 'tp') });
    expect(Object.keys(set).sort()).toEqual([
      'actions',
      'deleteActionIds',
      'deleteTouchpointIds',
      'touchpoints',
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
    expect(set.deleteTouchpointIds).toEqual(['latest']);
    expect(set.deleteActionIds).toEqual(['a1']);
  });
});

describe('planActionSave', () => {
  it('stamps updatedAt on an edited action and leaves completion as sent', () => {
    const open = action('a1', '2026-12-01');
    const completed = planActionSave({ prev: open, next: { ...open, completedAt: now }, now });
    expect(completed.actions[0]).toMatchObject({ completedAt: now, updatedAt: now });
    expect(planActionSave({ prev: open, next: open, now }).actions[0].completedAt).toBeUndefined();
  });

  it('leaves a new action without updatedAt', () => {
    const set = planActionSave({ next: action('a9', '2026-12-03'), now });
    expect(set.actions[0]).toMatchObject({ id: 'a9' });
    expect(set.actions[0].updatedAt).toBeUndefined();
  });
});

describe('organisation-written flags', () => {
  const base = { existingActions: [] as ActionItem[], changedBy: 'st_1', now, newId };
  it('plans actions without the flags the server derives', () => {
    const set = planTouchpointSave({
      ...base,
      next: t('2026-11-26', ['p1'], 'tp'),
      actionDrafts: [
        { text: 'Send deck', dueDate: '2026-12-01', ownerId: 'st_1' },
        { text: 'Done one', dueDate: '2026-12-02', ownerId: 'st_1', completedAt: now },
      ],
    });
    for (const a of set.actions) {
      expect(a).not.toHaveProperty('open');
      expect(a).not.toHaveProperty('completedOnTime');
    }
    expect(set.actions.map((a) => a.completedAt)).toEqual([undefined, now]);
  });
});

describe('planActionDelete', () => {
  it('deletes the action', () =>
    expect(planActionDelete({ prev: action('a1', '2026-12-01') }).deleteActionIds).toEqual(['a1']));
});
