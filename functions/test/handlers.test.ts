import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import type {
  ActionItem,
  Client,
  Engagement,
  LevelHistoryEntry,
  Project,
  Quote,
  Stakeholder,
} from '@/types';
import type { ConfigItem } from '@/types/config';
import { actionDigestRow, levelHistoryDigestRow, touchpointDigestRow } from '@/utils/crmDerived';
import { db } from '../src/admin';
import {
  handleActionWritten,
  handleLevelHistoryWritten,
  handleProjectWritten,
  handleQuoteVersionWritten,
  handleStakeholderWritten,
  handleTouchpointTypeWritten,
  handleTouchpointWritten,
  handleUnitWritten,
} from '../src/handlers';
import { clearFirestore } from './setup';

const seed = (docs: Record<string, object>): Promise<unknown> =>
  Promise.all(Object.entries(docs).map(([path, data]) => db.doc(path).set(data)));

const read = async (path: string): Promise<Record<string, unknown> | undefined> =>
  (await db.doc(path).get()).data();

const jobs = async (): Promise<Record<string, unknown>[]> =>
  (await db.collection('crmJobs').get()).docs.map((doc) => doc.data());

// Document data as a trigger passes it: cast to the app type, with syncAt still a Timestamp.
const asStored = <T>(data: Record<string, unknown>): T => data as T;

const touchpoint = (over: Partial<Engagement> & Pick<Engagement, 'id'>): Engagement => ({
  clientId: 'water',
  date: '2026-11-03',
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

const queuedJob = (kind: string, subjectId: string) => ({
  kind,
  subjectId,
  state: 'queued',
  stage: 0,
  step: 0,
  processed: 0,
  createdBy: 'system',
  createdAt: expect.any(String) as string,
  updatedAt: expect.any(String) as string,
});

const earlier = Timestamp.fromMillis(1_000);
const later = Timestamp.fromMillis(2_000);

// Water and rail sit under uk, under group. p1 belongs to rail.
const seedTree = (): Promise<unknown> =>
  seed({
    'clients/group': { id: 'group', name: 'Group' },
    'clients/uk': { id: 'uk', name: 'UK', parentId: 'group' },
    'clients/water': { id: 'water', name: 'Water', parentId: 'uk' },
    'clients/rail': { id: 'rail', name: 'Rail', parentId: 'uk' },
    'stakeholders/p1': { id: 'p1', fullName: 'Ann', clientId: 'rail' },
  });

beforeEach(async () => {
  await clearFirestore();
});

describe('handleTouchpointWritten', () => {
  it('touchpoint create updates the person, unit and digest', async () => {
    const created = touchpoint({ id: 'e1', clientId: 'water', stakeholderIds: ['p1'] });
    await seedTree();
    await seed({
      'engagements/e1': created,
      'projects/pr1': { id: 'pr1', name: 'Bid', stakeholderIds: ['p1'], involvedAt: '2026-12-01' },
    });

    await handleTouchpointWritten('e1', undefined, created);

    expect(await read('engagements/e1')).toMatchObject({
      unitIds: ['rail', 'water'],
      scopeIds: ['group', 'rail', 'uk', 'water'],
      hasOpenActions: false,
    });
    const person = await read('stakeholders/p1');
    expect(person).toMatchObject({
      lastTouchpointAt: '2026-11-03',
      firstTouchpointAt: '2026-11-03',
    });
    expect(person?.syncAt).toBeInstanceOf(Timestamp);
    expect((await read('clients/water'))?.lastTouchpointAt).toBe('2026-11-03');
    expect((await read('clients/rail'))?.lastTouchpointAt).toBe('2026-11-03');
    expect((await read('projects/pr1'))?.influenced).toBe(true);
    const digest = await read('crmDigests/touchpoints_2026-11-03');
    expect(digest?.rows).toEqual({ e1: touchpointDigestRow(created) });
  });

  it('touchpoint derived-only change writes nothing', async () => {
    const stored = touchpoint({ id: 'e1', clientId: 'water', stakeholderIds: ['p1'] });
    const person = { id: 'p1', fullName: 'Ann', clientId: 'rail', lastTouchpointAt: 'stale' };
    await seedTree();
    await seed({ 'stakeholders/p1': person, 'engagements/e1': stored });

    await handleTouchpointWritten(
      'e1',
      { ...stored, unitIds: ['water'], scopeIds: ['water'] },
      { ...stored, unitIds: ['rail', 'water'], scopeIds: ['group', 'rail', 'uk', 'water'] },
    );

    expect(await read('stakeholders/p1')).toEqual(person);
    expect(await read('engagements/e1')).toEqual(stored);
    expect(await read('clients/water')).toEqual({ id: 'water', name: 'Water', parentId: 'uk' });
    expect((await db.collection('crmDigests').get()).empty).toBe(true);
  });

  it("touchpoint delete clears the person's last touched and removes the digest row", async () => {
    const deleted = touchpoint({
      id: 'e1',
      clientId: 'water',
      stakeholderIds: ['p1'],
      unitIds: ['water'],
    });
    const other = { id: 'e9', date: '2026-11-03' };
    await seed({
      'stakeholders/p1': {
        id: 'p1',
        fullName: 'Ann',
        clientId: 'rail',
        lastTouchpointAt: '2026-11-03',
        firstTouchpointAt: '2026-11-03',
      },
      'clients/water': { id: 'water', name: 'Water', lastTouchpointAt: '2026-11-03' },
      'crmDigests/touchpoints_2026-11-03': {
        kind: 'touchpoints',
        day: '2026-11-03',
        rows: { e1: touchpointDigestRow(deleted), e9: other },
      },
    });

    await handleTouchpointWritten('e1', deleted, undefined);

    const person = await read('stakeholders/p1');
    expect(person).toBeDefined();
    expect(person && 'lastTouchpointAt' in person).toBe(false);
    expect(person && 'firstTouchpointAt' in person).toBe(false);
    const water = await read('clients/water');
    expect(water && 'lastTouchpointAt' in water).toBe(false);
    expect((await read('crmDigests/touchpoints_2026-11-03'))?.rows).toEqual({ e9: other });
  });

  it("touchpoint subject change refreshes its actions' touchpointSubject", async () => {
    const renamed = touchpoint({ id: 'e1', subject: 'New' });
    await seed({
      'engagements/e1': renamed,
      'actions/a1': action({ id: 'a1', touchpointId: 'e1', touchpointSubject: 'Old' }),
      'actions/a2': action({ id: 'a2', touchpointId: 'e2', touchpointSubject: 'Other' }),
    });

    await handleTouchpointWritten('e1', { ...renamed, subject: 'Old' }, renamed);

    expect((await read('actions/a1'))?.touchpointSubject).toBe('New');
    expect((await read('actions/a2'))?.touchpointSubject).toBe('Other');
  });

  it('touchpoint with no date resolves without throwing', async () => {
    const { date: _date, ...rest } = touchpoint({ id: 'e1', stakeholderIds: ['p1'] });
    const undated = asStored<Engagement>(rest);
    await seedTree();
    await seed({ 'engagements/e1': rest });

    await expect(handleTouchpointWritten('e1', undefined, undated)).resolves.toBeUndefined();
    await expect(handleTouchpointWritten('e1', undated, undefined)).resolves.toBeUndefined();

    expect((await db.collection('crmDigests').get()).empty).toBe(true);
  });
});

describe('handleActionWritten', () => {
  it('completing the last open action clears hasOpenActions and nextStepDueAt', async () => {
    const completed = action({
      id: 'a1',
      touchpointId: 'e1',
      completedAt: '2026-11-04',
      open: false,
    });
    await seed({
      'stakeholders/p1': {
        id: 'p1',
        fullName: 'Ann',
        clientId: 'rail',
        nextStepDueAt: '2026-11-05',
      },
      'engagements/e1': touchpoint({ id: 'e1', stakeholderIds: ['p1'], hasOpenActions: true }),
      'actions/a1': completed,
    });

    await handleActionWritten(
      'a1',
      { ...completed, completedAt: undefined, open: true },
      completed,
    );

    expect((await read('engagements/e1'))?.hasOpenActions).toBe(false);
    const person = await read('stakeholders/p1');
    expect(person).toBeDefined();
    expect(person && 'nextStepDueAt' in person).toBe(false);
    expect((await read('crmDigests/actions_2026-11-05'))?.rows).toEqual({
      a1: actionDigestRow(completed),
    });
  });

  it('action without an open flag gets one', async () => {
    const legacy = action({ id: 'a1', stakeholderIds: [] });
    await seed({ 'actions/a1': legacy });

    await handleActionWritten('a1', undefined, legacy);

    expect((await read('actions/a1'))?.open).toBe(true);
  });
});

describe('handleLevelHistoryWritten', () => {
  it('level history write upserts its digest row', async () => {
    const entry: LevelHistoryEntry = {
      id: 'h1',
      subjectType: 'stakeholder',
      subjectId: 'p1',
      level: 'relationship',
      to: 3,
      changedAt: '2026-11-02T09:00:00Z',
      changedBy: 'u1',
    };
    await seed({ 'levelHistory/h1': entry });

    await handleLevelHistoryWritten('h1', undefined, entry);

    expect((await read('crmDigests/levelHistory_2026-11-02'))?.rows).toEqual({
      h1: levelHistoryDigestRow(entry),
    });
  });
});

describe('handleStakeholderWritten', () => {
  it('stakeholder write without syncAt gets stamped', async () => {
    const after = { id: 'p1', fullName: 'Annie', clientId: 'rail', syncAt: earlier };
    await seed({ 'stakeholders/p1': after });

    await handleStakeholderWritten(
      'p1',
      asStored<Stakeholder>({ ...after, fullName: 'Ann' }),
      asStored<Stakeholder>(after),
    );

    const stamp = (await read('stakeholders/p1'))?.syncAt;
    expect(stamp).toBeInstanceOf(Timestamp);
    expect((stamp as Timestamp).toMillis()).toBeGreaterThan(earlier.toMillis());
    expect(await jobs()).toEqual([]);
  });

  it('stakeholder stamp skips a person deleted since the write', async () => {
    const after = { id: 'p1', fullName: 'Ann', clientId: 'rail' };

    await handleStakeholderWritten('p1', undefined, asStored<Stakeholder>(after));

    expect((await db.doc('stakeholders/p1').get()).exists).toBe(false);
  });

  it('stakeholder unit move queues a restampPerson job', async () => {
    const after = { id: 'p1', fullName: 'Ann', clientId: 'rail', syncAt: later };
    await seed({ 'stakeholders/p1': after });

    await handleStakeholderWritten(
      'p1',
      asStored<Stakeholder>({ ...after, clientId: 'water', syncAt: earlier }),
      asStored<Stakeholder>(after),
    );

    const queued = await jobs();
    expect(queued).toEqual([queuedJob('restampPerson', 'p1')]);
    expect(queued[0] && 'cursor' in queued[0]).toBe(false);
    expect(((await read('stakeholders/p1'))?.syncAt as Timestamp).isEqual(later)).toBe(true);
  });
});

describe('handleUnitWritten', () => {
  it('unit parent change queues a restampUnit job', async () => {
    const after = { id: 'water', name: 'Water', parentId: 'group', syncAt: later };
    await seed({ 'clients/water': after });

    await handleUnitWritten(
      'water',
      asStored<Client>({ ...after, parentId: 'uk', syncAt: earlier }),
      asStored<Client>(after),
    );

    expect(await jobs()).toEqual([queuedJob('restampUnit', 'water')]);
    expect(((await read('clients/water'))?.syncAt as Timestamp).isEqual(later)).toBe(true);
  });

  it('unit move delivered twice with one eventId leaves one restampUnit job', async () => {
    const after = { id: 'water', name: 'Water', parentId: 'group', syncAt: later };
    const before = asStored<Client>({ ...after, parentId: 'uk', syncAt: earlier });
    await seed({ 'clients/water': after });

    await handleUnitWritten('water', before, asStored<Client>(after), 'event-1');
    await handleUnitWritten('water', before, asStored<Client>(after), 'event-1');

    const queued = await db.collection('crmJobs').get();
    expect(queued.docs.map((doc) => doc.id)).toEqual(['restampUnit_water_event-1']);
    expect(queued.docs[0]?.data()).toEqual(queuedJob('restampUnit', 'water'));
  });
});

describe('handleProjectWritten', () => {
  it('project involvedAt change recomputes influenced', async () => {
    const after = {
      id: 'pr1',
      name: 'Won',
      stakeholderIds: ['p1'],
      involvedAt: '2026-02-01',
      influenced: false,
      approvedRevenue: 0,
      syncAt: later,
    };
    await seed({
      'projects/pr1': after,
      'engagements/t1': touchpoint({ id: 't1', date: '2026-01-05', stakeholderIds: ['p1'] }),
    });

    await handleProjectWritten(
      'pr1',
      asStored<Project>({ ...after, involvedAt: '2026-01-01', syncAt: earlier }),
      asStored<Project>(after),
    );

    expect((await read('projects/pr1'))?.influenced).toBe(true);
  });
});

describe('handleQuoteVersionWritten', () => {
  it('quote version write recomputes approvedRevenue', async () => {
    const version: Quote = {
      id: 'v1',
      quoteGroupId: 'q1',
      projectId: 'pr1',
      version: 1,
      description: '',
      status: 'Approved',
      dateCreated: '2026-01-01',
      items: [
        {
          id: 'v1-item',
          roleId: 'dev',
          roleName: 'Developer',
          band: 'Mid',
          hours: 10,
          rate: 100,
          total: 1000,
        },
      ],
      percentageItems: [],
      expenses: [],
      config: { upliftMultiplier: 1, contingencyPercent: 0, quoteDate: '2026-01-01' },
    };
    await seed({
      'projects/pr1': { id: 'pr1', name: 'Won', stakeholderIds: [] },
      'projects/pr1/quotes/q1': { id: 'q1', projectId: 'pr1' },
      'projects/pr1/quotes/q1/versions/v1': version,
    });

    await handleQuoteVersionWritten('pr1');

    expect((await read('projects/pr1'))?.approvedRevenue).toBe(1000);
  });
});

describe('handleTouchpointTypeWritten', () => {
  it('countsAsMeeting change queues a meetingType job', async () => {
    const before: ConfigItem = { id: 'meeting', name: 'Meeting', order: 1 };

    await handleTouchpointTypeWritten('meeting', before, { ...before, name: 'Meetings' });
    expect(await jobs()).toEqual([]);

    await handleTouchpointTypeWritten('meeting', before, {
      ...before,
      attrs: { countsAsMeeting: true },
    });
    expect(await jobs()).toEqual([queuedJob('meetingType', 'meeting')]);
  });
});
