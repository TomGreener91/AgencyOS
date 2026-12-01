import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ActionItem, Organisation, Touchpoint, Project, Quote, Person } from '@/types';
import type { ConfigItem, CustomFieldDefinition } from '@/types/config';
import { db } from '../src/admin';
import {
  handleActionWritten,
  handleCustomFieldWritten,
  handleProjectWritten,
  handleQuoteVersionWritten,
  handlePersonWritten,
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
  (await db.collection('backgroundJobs').get()).docs.map((doc) => doc.data());

// Document data as a trigger passes it: cast to the app type, with syncAt still a Timestamp.
const asStored = <T>(data: Record<string, unknown>): T => data as T;

const touchpoint = (over: Partial<Touchpoint> & Pick<Touchpoint, 'id'>): Touchpoint => ({
  organisationId: 'water',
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
  personIds: ['p1'],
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
    'organisations/group': { id: 'group', name: 'Group' },
    'organisations/uk': { id: 'uk', name: 'UK', parentId: 'group' },
    'organisations/water': { id: 'water', name: 'Water', parentId: 'uk' },
    'organisations/rail': { id: 'rail', name: 'Rail', parentId: 'uk' },
    'people/p1': { id: 'p1', fullName: 'Ann', organisationId: 'rail' },
  });

beforeEach(async () => {
  await clearFirestore();
});

describe('handleTouchpointWritten', () => {
  it('touchpoint create updates the person and unit', async () => {
    const created = touchpoint({ id: 'e1', organisationId: 'water', personIds: ['p1'] });
    await seedTree();
    await seed({
      'touchpoints/e1': created,
      'projects/pr1': { id: 'pr1', name: 'Bid', personIds: ['p1'], involvedAt: '2026-12-01' },
    });

    await handleTouchpointWritten('e1', undefined, created);

    expect(await read('touchpoints/e1')).toMatchObject({
      unitIds: ['rail', 'water'],
      scopeIds: ['group', 'rail', 'uk', 'water'],
      hasOpenActions: false,
    });
    const person = await read('people/p1');
    expect(person).toMatchObject({
      lastTouchpointAt: '2026-11-03',
      firstTouchpointAt: '2026-11-03',
    });
    expect(person?.syncAt).toBeInstanceOf(Timestamp);
    expect((await read('organisations/water'))?.lastTouchpointAt).toBe('2026-11-03');
    expect((await read('organisations/rail'))?.lastTouchpointAt).toBe('2026-11-03');
    expect((await read('projects/pr1'))?.influenced).toBe(true);
  });

  it('touchpoint derived-only change writes nothing', async () => {
    const stored = touchpoint({ id: 'e1', organisationId: 'water', personIds: ['p1'] });
    const person = { id: 'p1', fullName: 'Ann', organisationId: 'rail', lastTouchpointAt: 'stale' };
    await seedTree();
    await seed({ 'people/p1': person, 'touchpoints/e1': stored });

    await handleTouchpointWritten(
      'e1',
      { ...stored, unitIds: ['water'], scopeIds: ['water'] },
      { ...stored, unitIds: ['rail', 'water'], scopeIds: ['group', 'rail', 'uk', 'water'] },
    );

    expect(await read('people/p1')).toEqual(person);
    expect(await read('touchpoints/e1')).toEqual(stored);
    expect(await read('organisations/water')).toEqual({
      id: 'water',
      name: 'Water',
      parentId: 'uk',
    });
  });

  it("touchpoint delete clears the person's and unit's last touched", async () => {
    const deleted = touchpoint({
      id: 'e1',
      organisationId: 'water',
      personIds: ['p1'],
      unitIds: ['water'],
    });
    await seed({
      'people/p1': {
        id: 'p1',
        fullName: 'Ann',
        organisationId: 'rail',
        lastTouchpointAt: '2026-11-03',
        firstTouchpointAt: '2026-11-03',
      },
      'organisations/water': { id: 'water', name: 'Water', lastTouchpointAt: '2026-11-03' },
    });

    await handleTouchpointWritten('e1', deleted, undefined);

    const person = await read('people/p1');
    expect(person).toBeDefined();
    expect(person && 'lastTouchpointAt' in person).toBe(false);
    expect(person && 'firstTouchpointAt' in person).toBe(false);
    const water = await read('organisations/water');
    expect(water && 'lastTouchpointAt' in water).toBe(false);
  });

  it("touchpoint subject change refreshes its actions' touchpointSubject", async () => {
    const renamed = touchpoint({ id: 'e1', subject: 'New' });
    await seed({
      'touchpoints/e1': renamed,
      'actions/a1': action({ id: 'a1', touchpointId: 'e1', touchpointSubject: 'Old' }),
      'actions/a2': action({ id: 'a2', touchpointId: 'e2', touchpointSubject: 'Other' }),
    });

    await handleTouchpointWritten('e1', { ...renamed, subject: 'Old' }, renamed);

    expect((await read('actions/a1'))?.touchpointSubject).toBe('New');
    expect((await read('actions/a2'))?.touchpointSubject).toBe('Other');
  });

  it('touchpoint with no date resolves without throwing', async () => {
    const { date: _date, ...rest } = touchpoint({ id: 'e1', personIds: ['p1'] });
    const undated = asStored<Touchpoint>(rest);
    await seedTree();
    await seed({ 'touchpoints/e1': rest });

    await expect(handleTouchpointWritten('e1', undefined, undated)).resolves.toBeUndefined();
    await expect(handleTouchpointWritten('e1', undated, undefined)).resolves.toBeUndefined();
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
      'people/p1': {
        id: 'p1',
        fullName: 'Ann',
        organisationId: 'rail',
        nextStepDueAt: '2026-11-05',
      },
      'touchpoints/e1': touchpoint({ id: 'e1', personIds: ['p1'], hasOpenActions: true }),
      'actions/a1': completed,
    });

    await handleActionWritten(
      'a1',
      { ...completed, completedAt: undefined, open: true },
      completed,
    );

    expect((await read('touchpoints/e1'))?.hasOpenActions).toBe(false);
    const person = await read('people/p1');
    expect(person).toBeDefined();
    expect(person && 'nextStepDueAt' in person).toBe(false);
    expect((await read('actions/a1'))?.completedOnTime).toBe(true);
  });

  it('action without an open flag gets one', async () => {
    const legacy = action({ id: 'a1', personIds: [] });
    await seed({ 'actions/a1': legacy });

    await handleActionWritten('a1', undefined, legacy);

    expect((await read('actions/a1'))?.open).toBe(true);
  });
});

describe('handlePersonWritten', () => {
  it('person write without syncAt gets stamped', async () => {
    const after = { id: 'p1', fullName: 'Annie', organisationId: 'rail', syncAt: earlier };
    await seed({ 'people/p1': after });

    await handlePersonWritten(
      'p1',
      asStored<Person>({ ...after, fullName: 'Ann' }),
      asStored<Person>(after),
    );

    const stamp = (await read('people/p1'))?.syncAt;
    expect(stamp).toBeInstanceOf(Timestamp);
    expect((stamp as Timestamp).toMillis()).toBeGreaterThan(earlier.toMillis());
    expect(await jobs()).toEqual([]);
  });

  it('person stamp skips a person deleted since the write', async () => {
    const after = { id: 'p1', fullName: 'Ann', organisationId: 'rail' };

    await handlePersonWritten('p1', undefined, asStored<Person>(after));

    expect((await db.doc('people/p1').get()).exists).toBe(false);
  });

  it('person unit move queues a restampPerson job', async () => {
    const after = { id: 'p1', fullName: 'Ann', organisationId: 'rail', syncAt: later };
    await seed({ 'people/p1': after });

    await handlePersonWritten(
      'p1',
      asStored<Person>({ ...after, organisationId: 'water', syncAt: earlier }),
      asStored<Person>(after),
    );

    const queued = await jobs();
    expect(queued).toEqual([queuedJob('restampPerson', 'p1')]);
    expect(queued[0] && 'cursor' in queued[0]).toBe(false);
    expect(((await read('people/p1'))?.syncAt as Timestamp).isEqual(later)).toBe(true);
  });

  it("changing a person's answer queues restampFieldsPerson", async () => {
    const after = {
      id: 'p1',
      fullName: 'Ann',
      organisationId: 'rail',
      fields: { m: ['uk'] },
      syncAt: later,
    };
    await seed({ 'people/p1': after });

    await handlePersonWritten(
      'p1',
      asStored<Person>({ ...after, fields: { m: ['ie'] }, syncAt: earlier }),
      asStored<Person>(after),
    );
    await handlePersonWritten(
      'p1',
      asStored<Person>({ ...after, fullName: 'Annie', syncAt: earlier }),
      asStored<Person>(after),
    );

    expect(await jobs()).toEqual([queuedJob('restampFieldsPerson', 'p1')]);
  });
});

describe('handleUnitWritten', () => {
  it('unit parent change queues a restampUnit job', async () => {
    const after = { id: 'water', name: 'Water', parentId: 'group', syncAt: later };
    await seed({ 'organisations/water': after });

    await handleUnitWritten(
      'water',
      asStored<Organisation>({ ...after, parentId: 'uk', syncAt: earlier }),
      asStored<Organisation>(after),
    );

    expect(await jobs()).toEqual([queuedJob('restampUnit', 'water')]);
    expect(((await read('organisations/water'))?.syncAt as Timestamp).isEqual(later)).toBe(true);
  });

  it('unit move delivered twice with one eventId leaves one restampUnit job', async () => {
    const after = { id: 'water', name: 'Water', parentId: 'group', syncAt: later };
    const before = asStored<Organisation>({ ...after, parentId: 'uk', syncAt: earlier });
    await seed({ 'organisations/water': after });

    await handleUnitWritten('water', before, asStored<Organisation>(after), 'event-1');
    await handleUnitWritten('water', before, asStored<Organisation>(after), 'event-1');

    const queued = await db.collection('backgroundJobs').get();
    expect(queued.docs.map((doc) => doc.id)).toEqual(['restampUnit_water_event-1']);
    expect(queued.docs[0]?.data()).toEqual(queuedJob('restampUnit', 'water'));
  });

  it("changing a unit's answer queues restampFieldsUnit", async () => {
    const after = {
      id: 'water',
      name: 'Water',
      parentId: 'uk',
      fields: { m: ['uk'] },
      syncAt: later,
    };
    await seed({ 'organisations/water': after });

    await handleUnitWritten(
      'water',
      asStored<Organisation>({ ...after, fields: {}, syncAt: earlier }),
      asStored<Organisation>(after),
    );

    expect(await jobs()).toEqual([queuedJob('restampFieldsUnit', 'water')]);
  });
});

describe('handleProjectWritten', () => {
  it('project involvedAt change recomputes influenced', async () => {
    const after = {
      id: 'pr1',
      name: 'Won',
      personIds: ['p1'],
      involvedAt: '2026-02-01',
      influenced: false,
      approvedRevenue: 0,
      syncAt: later,
    };
    await seed({
      'projects/pr1': after,
      'touchpoints/t1': touchpoint({ id: 't1', date: '2026-01-05', personIds: ['p1'] }),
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
      'projects/pr1': { id: 'pr1', name: 'Won', personIds: [] },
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

describe('handleCustomFieldWritten', () => {
  const field: CustomFieldDefinition = {
    id: 'm',
    name: 'Market',
    kind: 'single',
    appliesTo: ['organisation'],
    order: 0,
  };

  it('a new field queues restampFieldsAll', async () => {
    await handleCustomFieldWritten('m', undefined, field, 'event-1');
    await handleCustomFieldWritten('m', field, { ...field, name: 'Markets' }, 'event-2');

    const queued = await db.collection('backgroundJobs').get();
    expect(queued.docs.map((doc) => doc.id)).toEqual(['restampFieldsAll_m_event-1']);
    expect(queued.docs[0]?.data()).toEqual(queuedJob('restampFieldsAll', 'm'));
  });
});
