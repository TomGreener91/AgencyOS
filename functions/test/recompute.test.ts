import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ActionItem, Engagement, Quote } from '@/types';
import { actionDigestRow, touchpointDigestRow } from '@/utils/crmDerived';
import { calculateApprovedProjectBudget } from '@/utils/project';
import { db } from '../src/admin';
import {
  recomputeAction,
  recomputePeople,
  recomputeProjects,
  recomputeProjectsOfPeople,
  recomputeTouchpoint,
  recomputeUnits,
  refreshActionSubjects,
  syncDigestRow,
} from '../src/recompute';
import { writeIfChanged } from '../src/writes';
import { clearFirestore } from './setup';

const seed = (docs: Record<string, object>): Promise<unknown> =>
  Promise.all(Object.entries(docs).map(([path, data]) => db.doc(path).set(data)));

const read = async (path: string): Promise<Record<string, unknown> | undefined> =>
  (await db.doc(path).get()).data();

const touchpoint = (over: Partial<Engagement> & Pick<Engagement, 'id'>): Engagement => ({
  clientId: 'water',
  date: '2026-11-01',
  subject: 'Intro',
  notes: 'private notes',
  internalAttendeeIds: ['s1'],
  externalAttendeeNames: [],
  ...over,
});

const action = (over: Partial<ActionItem> & Pick<ActionItem, 'id'>): ActionItem => ({
  text: 'Call back',
  dueDate: '2026-11-05',
  ownerId: 'u1',
  stakeholderIds: ['p1'],
  createdAt: '2026-11-01',
  createdBy: 'u1',
  ...over,
});

const quoteVersion = (id: string, version: number, hours: number): Quote => ({
  id,
  quoteGroupId: 'q1',
  projectId: 'pr1',
  version,
  description: '',
  status: 'Approved',
  dateCreated: '2026-01-01',
  items: [
    {
      id: `${id}-item`,
      roleId: 'dev',
      roleName: 'Developer',
      band: 'Mid',
      hours,
      rate: 100,
      total: hours * 100,
    },
  ],
  percentageItems: [],
  expenses: [],
  config: { upliftMultiplier: 1, contingencyPercent: 0, quoteDate: '2026-01-01' },
});

// Task 2's tree: water and rail sit under uk, under group. p1 belongs to rail.
const seedTree = (): Promise<unknown> =>
  seed({
    'clients/group': { id: 'group', name: 'Group' },
    'clients/uk': { id: 'uk', name: 'UK', parentId: 'group' },
    'clients/water': { id: 'water', name: 'Water', parentId: 'uk' },
    'clients/rail': { id: 'rail', name: 'Rail', parentId: 'uk' },
    'stakeholders/p1': { id: 'p1', fullName: 'Ann', clientId: 'rail' },
  });

// Task 3's fixture, plus the touchpoint types it names.
const seedActivity = (): Promise<unknown> =>
  seed({
    'configurations/master/touchpointTypes/call': { id: 'call', name: 'Call', order: 0 },
    'configurations/master/touchpointTypes/meeting': {
      id: 'meeting',
      name: 'Meeting',
      order: 1,
      attrs: { countsAsMeeting: true },
    },
    'stakeholders/p1': { id: 'p1', fullName: 'Ann', clientId: 'rail' },
    'engagements/t1': touchpoint({
      id: 't1',
      date: '2026-03-01',
      typeId: 'call',
      stakeholderIds: ['p1'],
    }),
    'engagements/t2': touchpoint({
      id: 't2',
      date: '2026-01-05',
      typeId: 'call',
      stakeholderIds: ['p1'],
    }),
    'engagements/t3': touchpoint({
      id: 't3',
      date: '2026-02-10',
      typeId: 'meeting',
      stakeholderIds: ['p1'],
    }),
    'engagements/t4': touchpoint({
      id: 't4',
      date: '2025-12-01',
      typeId: 'meeting',
      stakeholderIds: ['p2'],
    }),
    'actions/a1': action({ id: 'a1', dueDate: '2026-04-01', open: true }),
    'actions/a2': action({
      id: 'a2',
      dueDate: '2026-03-15',
      completedAt: '2026-03-10',
      open: false,
    }),
  });

beforeEach(async () => {
  await clearFirestore();
});

describe('recomputeTouchpoint', () => {
  it("stamps scope from the unit and its people's units", async () => {
    await seedTree();
    await seed({
      'engagements/e1': touchpoint({ id: 'e1', clientId: 'water', stakeholderIds: ['p1'] }),
    });

    expect(await recomputeTouchpoint('e1')).toEqual({ unitIds: ['rail', 'water'] });

    const stored = await read('engagements/e1');
    expect(stored).toMatchObject({
      scopeIds: ['group', 'rail', 'uk', 'water'],
      unitIds: ['rail', 'water'],
      hasOpenActions: false,
    });
    expect(stored?.syncAt).toBeUndefined();
  });

  it('sets hasOpenActions for an open linked action', async () => {
    await seedTree();
    await seed({
      'engagements/e1': touchpoint({ id: 'e1', stakeholderIds: ['p1'] }),
      'actions/a1': action({ id: 'a1', touchpointId: 'e1', open: true }),
      'actions/a2': action({
        id: 'a2',
        touchpointId: 'e1',
        completedAt: '2026-11-02',
        open: false,
      }),
    });

    await recomputeTouchpoint('e1');

    expect((await read('engagements/e1'))?.hasOpenActions).toBe(true);
  });

  it('returns null for a missing touchpoint', async () => {
    expect(await recomputeTouchpoint('ghost')).toBeNull();
    expect((await db.doc('engagements/ghost').get()).exists).toBe(false);
  });
});

describe('recomputeAction', () => {
  it('derives open, scope and the touchpoint subject without stamping', async () => {
    await seedTree();
    await seed({
      'engagements/e1': touchpoint({ id: 'e1', subject: 'Kick-off' }),
      'actions/a1': action({
        id: 'a1',
        clientId: 'water',
        stakeholderIds: ['p1'],
        touchpointId: 'e1',
      }),
    });

    await recomputeAction('a1');

    const stored = await read('actions/a1');
    expect(stored).toMatchObject({
      open: true,
      scopeIds: ['group', 'rail', 'uk', 'water'],
      unitIds: ['rail', 'water'],
      touchpointSubject: 'Kick-off',
    });
    expect(stored?.syncAt).toBeUndefined();
  });

  it('closes a completed action and removes the subject when there is no touchpoint', async () => {
    await seed({
      'actions/a1': action({
        id: 'a1',
        stakeholderIds: [],
        completedAt: '2026-11-02',
        open: true,
        touchpointSubject: 'Old',
      }),
    });

    await recomputeAction('a1');

    const stored = await read('actions/a1');
    expect(stored).toMatchObject({ open: false, scopeIds: [], unitIds: [] });
    expect(stored && 'touchpointSubject' in stored).toBe(false);
  });
});

describe('refreshActionSubjects', () => {
  it("copies the touchpoint's subject onto its actions only", async () => {
    await seed({
      'engagements/e1': touchpoint({ id: 'e1', subject: 'New' }),
      'actions/a1': action({ id: 'a1', touchpointId: 'e1', touchpointSubject: 'Old' }),
      'actions/a2': action({ id: 'a2', touchpointId: 'e1', touchpointSubject: 'Old' }),
      'actions/a3': action({ id: 'a3', touchpointId: 'e2', touchpointSubject: 'Other' }),
    });

    await refreshActionSubjects('e1');

    expect((await read('actions/a1'))?.touchpointSubject).toBe('New');
    expect((await read('actions/a2'))?.touchpointSubject).toBe('New');
    expect((await read('actions/a3'))?.touchpointSubject).toBe('Other');
  });
});

describe('recomputePeople', () => {
  it('derives last, first, first meeting and next step', async () => {
    await seedActivity();

    await recomputePeople(['p1']);

    const stored = await read('stakeholders/p1');
    expect(stored).toMatchObject({
      lastTouchpointAt: '2026-03-01',
      firstTouchpointAt: '2026-01-05',
      firstMeetingAt: '2026-02-10',
      nextStepDueAt: '2026-04-01',
    });
    expect(stored?.syncAt).toBeInstanceOf(Timestamp);
  });

  it('removes fields when nothing remains', async () => {
    await seed({
      'stakeholders/p1': {
        id: 'p1',
        fullName: 'Ann',
        clientId: 'rail',
        lastTouchpointAt: '2026-01-01',
        firstTouchpointAt: '2026-01-01',
        firstMeetingAt: '2026-01-01',
        nextStepDueAt: '2026-01-01',
      },
    });

    await recomputePeople(['p1']);

    const stored = await read('stakeholders/p1');
    expect(stored).toBeDefined();
    for (const field of [
      'lastTouchpointAt',
      'firstTouchpointAt',
      'firstMeetingAt',
      'nextStepDueAt',
    ]) {
      expect(stored && field in stored, field).toBe(false);
    }
    expect(stored?.syncAt).toBeInstanceOf(Timestamp);
  });

  it('writes nothing when values are unchanged', async () => {
    await seedActivity();

    await recomputePeople(['p1']);
    const first = (await read('stakeholders/p1'))?.syncAt;
    await recomputePeople(['p1']);
    const second = (await read('stakeholders/p1'))?.syncAt;

    expect(first).toBeInstanceOf(Timestamp);
    expect((second as Timestamp).isEqual(first as Timestamp)).toBe(true);
  });

  it('skips a missing person', async () => {
    await recomputePeople(['ghost']);

    expect((await db.doc('stakeholders/ghost').get()).exists).toBe(false);
  });
});

describe('recomputeUnits', () => {
  it('uses touchpoints whose unitIds include the unit', async () => {
    await seedTree();
    await seed({
      'clients/uk': { id: 'uk', name: 'UK', parentId: 'group', lastTouchpointAt: '2026-01-01' },
      'engagements/e1': touchpoint({
        id: 'e1',
        clientId: 'water',
        unitIds: ['rail', 'water'],
        date: '2026-03-01',
      }),
      'engagements/e2': touchpoint({
        id: 'e2',
        clientId: 'water',
        unitIds: ['water'],
        date: '2026-05-01',
      }),
    });

    await recomputeUnits(['rail', 'water', 'uk', 'ghost']);

    const rail = await read('clients/rail');
    expect(rail?.lastTouchpointAt).toBe('2026-03-01');
    expect(rail?.syncAt).toBeInstanceOf(Timestamp);
    expect((await read('clients/water'))?.lastTouchpointAt).toBe('2026-05-01');
    const uk = await read('clients/uk');
    expect(uk && 'lastTouchpointAt' in uk).toBe(false);
    expect((await db.doc('clients/ghost').get()).exists).toBe(false);
  });
});

describe('recomputeProjects', () => {
  it('sets influenced and approvedRevenue', async () => {
    const versions = [quoteVersion('v1', 1, 10), quoteVersion('v2', 2, 15)];
    await seed({
      'projects/pr1': { id: 'pr1', name: 'Won', stakeholderIds: ['p1'], involvedAt: '2026-02-01' },
      'projects/pr2': {
        id: 'pr2',
        name: 'Too late',
        stakeholderIds: ['p1'],
        involvedAt: '2026-01-01',
      },
      'projects/pr3': { id: 'pr3', name: 'Never involved', stakeholderIds: ['p1'] },
      'projects/pr1/quotes/q1': { id: 'q1', projectId: 'pr1' },
      'projects/pr1/quotes/q1/versions/v1': versions[0],
      'projects/pr1/quotes/q1/versions/v2': versions[1],
      'engagements/t1': touchpoint({ id: 't1', date: '2026-01-05', stakeholderIds: ['p1'] }),
    });

    await recomputeProjects(['pr1', 'pr2', 'pr3']);

    const won = await read('projects/pr1');
    expect(won?.influenced).toBe(true);
    expect(won?.approvedRevenue).toBe(calculateApprovedProjectBudget(versions));
    expect(won?.approvedRevenue).toBe(1500);
    expect(won?.syncAt).toBeInstanceOf(Timestamp);
    expect(await read('projects/pr2')).toMatchObject({ influenced: false, approvedRevenue: 0 });
    expect(await read('projects/pr3')).toMatchObject({ influenced: false, approvedRevenue: 0 });
  });

  it('checks people in chunks of 30', async () => {
    const people = Array.from({ length: 31 }, (_, index) => `p${index}`);
    await seed({
      'projects/pr1': {
        id: 'pr1',
        name: 'Crowded',
        stakeholderIds: people,
        involvedAt: '2026-02-01',
      },
      'engagements/t1': touchpoint({ id: 't1', date: '2026-01-05', stakeholderIds: ['p30'] }),
    });

    await recomputeProjects(['pr1']);

    expect((await read('projects/pr1'))?.influenced).toBe(true);
  });
});

describe('recomputeProjectsOfPeople', () => {
  it('recomputes every project that lists one of the people', async () => {
    await seed({
      'projects/pr1': { id: 'pr1', name: 'One', stakeholderIds: ['p1'] },
      'projects/pr2': { id: 'pr2', name: 'Two', stakeholderIds: ['p2', 'p1'] },
      'projects/pr3': { id: 'pr3', name: 'Three', stakeholderIds: ['p3'] },
    });

    await recomputeProjectsOfPeople(['p1', 'p1']);

    expect(await read('projects/pr1')).toMatchObject({ influenced: false, approvedRevenue: 0 });
    expect(await read('projects/pr2')).toMatchObject({ influenced: false, approvedRevenue: 0 });
    expect(await read('projects/pr3')).toEqual({
      id: 'pr3',
      name: 'Three',
      stakeholderIds: ['p3'],
    });
  });
});

describe('syncDigestRow', () => {
  it('moves a row when the date changes', async () => {
    const moved = touchpoint({ id: 'e1', date: '2026-11-03T10:00:00Z', stakeholderIds: ['p1'] });
    const other = { id: 'e9', date: '2026-11-01' };
    await seed({
      'engagements/e1': moved,
      'crmDigests/touchpoints_2026-11-01': {
        kind: 'touchpoints',
        day: '2026-11-01',
        rows: { e1: touchpointDigestRow({ ...moved, date: '2026-11-01' }), e9: other },
      },
    });

    await syncDigestRow('touchpoints', 'e1', { upsertDay: '2026-11-03', removeDay: '2026-11-01' });

    const current = await read('crmDigests/touchpoints_2026-11-03');
    expect(current).toMatchObject({ kind: 'touchpoints', day: '2026-11-03' });
    expect(current?.rows).toEqual({ e1: touchpointDigestRow(moved) });
    expect(current?.syncAt).toBeInstanceOf(Timestamp);
    const old = await read('crmDigests/touchpoints_2026-11-01');
    expect(old?.rows).toEqual({ e9: other });
    expect(old?.syncAt).toBeInstanceOf(Timestamp);
  });

  it('replaces a row whole, dropping fields the source no longer has', async () => {
    const reopened = action({ id: 'a1', dueDate: '2026-11-05' });
    await seed({
      'actions/a1': reopened,
      'crmDigests/actions_2026-11-05': {
        kind: 'actions',
        day: '2026-11-05',
        rows: { a1: actionDigestRow({ ...reopened, completedAt: '2026-11-02' }) },
      },
    });

    await syncDigestRow('actions', 'a1', { upsertDay: '2026-11-05' });

    expect((await read('crmDigests/actions_2026-11-05'))?.rows).toEqual({
      a1: actionDigestRow(reopened),
    });
  });

  it('removes the row when the source is deleted', async () => {
    const kept = actionDigestRow(action({ id: 'a2' }));
    await seed({
      'crmDigests/actions_2026-11-05': {
        kind: 'actions',
        day: '2026-11-05',
        rows: { a1: actionDigestRow(action({ id: 'a1' })), a2: kept },
      },
      'crmDigests/actions_2026-11-07': {
        kind: 'actions',
        day: '2026-11-07',
        rows: { a1: actionDigestRow(action({ id: 'a1', dueDate: '2026-11-07' })) },
      },
    });

    await syncDigestRow('actions', 'a1', { upsertDay: '2026-11-07', removeDay: '2026-11-05' });

    expect((await read('crmDigests/actions_2026-11-05'))?.rows).toEqual({ a2: kept });
    expect((await read('crmDigests/actions_2026-11-07'))?.rows).toEqual({});
  });

  it('writes no row for a source without a date but still leaves the old day', async () => {
    await seed({
      'levelHistory/h1': {
        id: 'h1',
        subjectType: 'stakeholder',
        subjectId: 'p1',
        level: 'relationship',
        to: 3,
      },
      'crmDigests/levelHistory_2026-11-01': {
        kind: 'levelHistory',
        day: '2026-11-01',
        rows: { h1: { id: 'h1', changedAt: '2026-11-01' } },
      },
    });

    await syncDigestRow('levelHistory', 'h1', { removeDay: '2026-11-01' });

    expect((await read('crmDigests/levelHistory_2026-11-01'))?.rows).toEqual({});
    expect((await db.collection('crmDigests').get()).size).toBe(1);
  });

  it('leaves a well-formed document when removing from a day with no digest', async () => {
    await syncDigestRow('actions', 'a1', { removeDay: '2026-11-09' });

    const removed = await read('crmDigests/actions_2026-11-09');
    expect(removed).toMatchObject({ kind: 'actions', day: '2026-11-09' });
    expect(removed?.syncAt).toBeInstanceOf(Timestamp);
    expect(removed?.rows ?? {}).toEqual({});
  });
});

describe('writeIfChanged', () => {
  it('does nothing for a missing document', async () => {
    const ref = db.doc('stakeholders/ghost');

    expect(await writeIfChanged(ref, {}, { lastTouchpointAt: '2026-01-01' }, { stamp: true })).toBe(
      false,
    );
    expect((await ref.get()).exists).toBe(false);
  });
});
