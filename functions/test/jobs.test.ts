import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ActionItem, Touchpoint } from '@/types';
import type { BackgroundJob, BackgroundJobKind } from '@/utils/backgroundJobs';
import { db } from '../src/admin';
import { handleJobWritten, startBackfill } from '../src/jobs';
import { clearFirestore } from './setup';

const CHUNK_SIZE = 2;
const MAX_RUNS = 20;

const seed = (docs: Record<string, object>): Promise<unknown> =>
  Promise.all(Object.entries(docs).map(([path, data]) => db.doc(path).set(data)));

const read = async (path: string): Promise<Record<string, unknown> | undefined> =>
  (await db.doc(path).get()).data();

const readJob = async (id: string): Promise<BackgroundJob | undefined> =>
  (await db.doc(`backgroundJobs/${id}`).get()).data() as BackgroundJob | undefined;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const expectExpiryInAWeek = (job?: Record<string, unknown>): void => {
  expect(job?.expireAt).toBeInstanceOf(Timestamp);
  const ms = (job?.expireAt as Timestamp).toMillis() - Date.now();
  expect(ms).toBeGreaterThan(WEEK_MS - 60_000);
  expect(ms).toBeLessThanOrEqual(WEEK_MS);
};

const isActive = (job?: BackgroundJob): job is BackgroundJob =>
  !!job && (job.state === 'queued' || job.state === 'running');

// No trigger fires in the tests, so this replays each job write as onBackgroundJobWritten would see it.
const runJob = async (
  id: string,
  opts: Parameters<typeof handleJobWritten>[3] = {},
): Promise<BackgroundJob | undefined> => {
  let before: BackgroundJob | undefined;
  let after = await readJob(id);
  for (let run = 0; run < MAX_RUNS && isActive(after); run += 1) {
    await handleJobWritten(id, before, after, { chunkSize: CHUNK_SIZE, ...opts });
    before = after;
    after = await readJob(id);
  }
  return after;
};

const queueJob = async (
  id: string,
  kind: BackgroundJobKind,
  subjectId?: string,
): Promise<BackgroundJob> => {
  const job = {
    kind,
    ...(subjectId ? { subjectId } : {}),
    state: 'queued',
    stage: 0,
    step: 0,
    processed: 0,
    createdBy: 'system',
    createdAt: '2026-11-30T09:00:00.000Z',
    updatedAt: '2026-11-30T09:00:00.000Z',
  };
  await db.doc(`backgroundJobs/${id}`).set(job);
  return job as unknown as BackgroundJob;
};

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
  dueDate: '2026-11-20',
  ownerId: 'u1',
  personIds: ['p1'],
  createdAt: '2026-11-01',
  createdBy: 'u1',
  ...over,
});

beforeEach(async () => {
  await clearFirestore();
});

describe('handleJobWritten', () => {
  it('backfill fills completedOnTime, direction and answer keys', async () => {
    const first = touchpoint({
      id: 'e1',
      personIds: ['p1'],
      fields: { f1: ['a', 'b'], f2: ['c'] },
    });
    const second = touchpoint({ id: 'e2', date: '2026-11-10', personIds: ['p1'] });
    // Stored before open flags existed, so only the actions stage can give them.
    const legacyAction = action({ id: 'a1', touchpointId: 'e1' });
    const doneLate = action({ id: 'a2', dueDate: '2026-11-05', completedAt: '2026-11-07' });
    await seed({
      'configurations/master/customFields/market': {
        name: 'Market',
        kind: 'single',
        appliesTo: ['organisation'],
        order: 0,
      },
      'organisations/water': { id: 'water', name: 'Water', fields: { market: ['uk'] } },
      // No touchpoint names this unit, so no recompute writes it and only the stamp pass can.
      'organisations/quiet': { id: 'quiet', name: 'Quiet' },
      'people/p1': { id: 'p1', fullName: 'Ann', organisationId: 'water' },
      'projects/pr1': { id: 'pr1', name: 'Bid', personIds: ['p1'], involvedAt: '2026-12-01' },
      'touchpoints/e1': first,
      'touchpoints/e2': second,
      'actions/a1': legacyAction,
      'actions/a2': doneLate,
    });
    await queueJob('j1', 'backfill');

    const job = await runJob('j1');

    expect(job).toMatchObject({ state: 'done', stage: 5, processed: 10 });
    expect(job && 'cursor' in job).toBe(false);
    expect(await read('touchpoints/e1')).toMatchObject({
      unitIds: ['water'],
      scopeIds: ['water'],
      hasOpenActions: true,
      answeredFieldIds: ['f1', 'f2'],
      multiValuedFieldIds: ['f1'],
      fieldValueKeys: ['market:uk'],
    });
    expect(await read('touchpoints/e2')).toMatchObject({
      hasOpenActions: false,
      answeredFieldIds: [],
      multiValuedFieldIds: [],
      fieldValueKeys: ['market:uk'],
    });
    expect(await read('actions/a1')).toMatchObject({
      open: true,
      completedOnTime: false,
      unitIds: ['water'],
      scopeIds: ['water'],
      touchpointSubject: 'Intro',
    });
    expect(await read('actions/a2')).toMatchObject({ open: false, completedOnTime: false });
    expect(await read('people/p1')).toMatchObject({
      firstTouchpointAt: '2026-11-03',
      lastTouchpointAt: '2026-11-10',
      nextStepDueAt: '2026-11-20',
    });
    expect((await read('organisations/water'))?.lastTouchpointAt).toBe('2026-11-10');
    expect(await read('projects/pr1')).toMatchObject({ influenced: true, approvedRevenue: 0 });
    for (const path of [
      'organisations/water',
      'organisations/quiet',
      'people/p1',
      'projects/pr1',
    ]) {
      expect((await read(path))?.syncAt, path).toBeInstanceOf(Timestamp);
    }
  });

  it("restampFieldsPerson rewrites only that person's touchpoints' answer keys", async () => {
    await seed({
      'configurations/master/customFields/market': {
        name: 'Market',
        kind: 'multi',
        appliesTo: ['person'],
        order: 0,
      },
      'organisations/water': { id: 'water', name: 'Water' },
      'people/p1': {
        id: 'p1',
        fullName: 'Ann',
        organisationId: 'water',
        fields: { market: ['ie'] },
      },
      ...Object.fromEntries(
        ['e1', 'e2', 'e3'].map((id) => [
          `touchpoints/${id}`,
          touchpoint({ id, personIds: ['p1'], fieldValueKeys: ['market:uk'] }),
        ]),
      ),
      'touchpoints/other': touchpoint({ id: 'other', fieldValueKeys: ['market:uk'] }),
    });
    await queueJob('j1', 'restampFieldsPerson', 'p1');

    const job = await runJob('j1');

    expect(job).toMatchObject({ state: 'done', stage: 0, processed: 3 });
    for (const id of ['e1', 'e2', 'e3']) {
      expect((await read(`touchpoints/${id}`))?.fieldValueKeys, id).toEqual(['market:ie']);
    }
    expect((await read('touchpoints/other'))?.fieldValueKeys).toEqual(['market:uk']);
  });

  it('restampFieldsUnit rewrites the answer keys under the unit, with inherited answers', async () => {
    await seed({
      'configurations/master/customFields/market': {
        name: 'Market',
        kind: 'single',
        appliesTo: ['organisation'],
        inheritInTree: true,
        order: 0,
      },
      'organisations/uk': { id: 'uk', name: 'UK', fields: { market: ['gb'] } },
      'organisations/water': { id: 'water', name: 'Water', parentId: 'uk' },
      'touchpoints/e1': touchpoint({ id: 'e1', scopeIds: ['uk', 'water'], fieldValueKeys: [] }),
      'touchpoints/other': touchpoint({ id: 'other', organisationId: 'x', scopeIds: ['x'] }),
    });
    await queueJob('j1', 'restampFieldsUnit', 'uk');

    expect(await runJob('j1')).toMatchObject({ state: 'done', processed: 1 });
    expect((await read('touchpoints/e1'))?.fieldValueKeys).toEqual(['market:gb']);
    expect((await read('touchpoints/other'))?.fieldValueKeys).toBeUndefined();
  });

  it('restampFieldsAll rewrites every touchpoint with the none key for a new field', async () => {
    await seed({
      'configurations/master/customFields/market': {
        name: 'Market',
        kind: 'single',
        appliesTo: ['person'],
        order: 0,
      },
      'organisations/water': { id: 'water', name: 'Water' },
      ...Object.fromEntries(
        ['e1', 'e2', 'e3'].map((id) => [`touchpoints/${id}`, touchpoint({ id })]),
      ),
    });
    await queueJob('j1', 'restampFieldsAll', 'market');

    expect(await runJob('j1')).toMatchObject({ state: 'done', processed: 3 });
    for (const id of ['e1', 'e2', 'e3']) {
      expect((await read(`touchpoints/${id}`))?.fieldValueKeys, id).toEqual(['market:']);
    }
  });

  it('backfill stamps a reference document whose syncAt is a map', async () => {
    // An old full write can turn the Timestamp into a plain map, which the delta query can't order.
    await seed({
      'organisations/quiet': { id: 'quiet', name: 'Quiet', syncAt: { seconds: 1, nanoseconds: 0 } },
    });
    await queueJob('j1', 'backfill');

    const job = await runJob('j1');

    expect(job).toMatchObject({ state: 'done' });
    expect((await read('organisations/quiet'))?.syncAt).toBeInstanceOf(Timestamp);
  });

  it('restampUnit rewrites scopeIds across several chunks', async () => {
    const staleScope = { unitIds: ['water'], scopeIds: ['group', 'uk', 'water'] };
    // Water has moved from uk to eu.
    await seed({
      'organisations/group': { id: 'group', name: 'Group' },
      'organisations/uk': { id: 'uk', name: 'UK', parentId: 'group' },
      'organisations/eu': { id: 'eu', name: 'EU', parentId: 'group' },
      'organisations/water': { id: 'water', name: 'Water', parentId: 'eu' },
      'organisations/rail': { id: 'rail', name: 'Rail', parentId: 'uk' },
      ...Object.fromEntries(
        ['e1', 'e2', 'e3', 'e4', 'e5'].map((id) => [
          `touchpoints/${id}`,
          touchpoint({ id, ...staleScope }),
        ]),
      ),
      'touchpoints/other': touchpoint({
        id: 'other',
        organisationId: 'rail',
        unitIds: ['rail'],
        scopeIds: ['group', 'rail', 'uk'],
      }),
      'actions/a1': action({ id: 'a1', organisationId: 'water', personIds: [], ...staleScope }),
    });
    await queueJob('j1', 'restampUnit', 'water');

    const job = await runJob('j1');

    // Five touchpoints in chunks of two take three steps, then one for the action.
    expect(job).toMatchObject({ state: 'done', stage: 1, step: 4, processed: 6 });
    for (const id of ['e1', 'e2', 'e3', 'e4', 'e5']) {
      expect((await read(`touchpoints/${id}`))?.scopeIds, id).toEqual(['eu', 'group', 'water']);
    }
    expect((await read('actions/a1'))?.scopeIds).toEqual(['eu', 'group', 'water']);
    expect((await read('touchpoints/other'))?.scopeIds).toEqual(['group', 'rail', 'uk']);
  });

  it("meetingType recomputes the first meeting of the type's people", async () => {
    await seed({
      'configurations/master/touchpointTypes/meeting': {
        id: 'meeting',
        name: 'Meeting',
        order: 1,
        attrs: { countsAsMeeting: true },
      },
      'people/p1': { id: 'p1', fullName: 'Ann', organisationId: 'water' },
      'touchpoints/e1': touchpoint({ id: 'e1', typeId: 'meeting', personIds: ['p1'] }),
    });
    await queueJob('j1', 'meetingType', 'meeting');

    const job = await runJob('j1');

    expect(job).toMatchObject({ state: 'done', processed: 1 });
    expect((await read('people/p1'))?.firstMeetingAt).toBe('2026-11-03');
  });

  it('a duplicate event for an old step does nothing', async () => {
    const scoped = { unitIds: ['water'], scopeIds: ['water'] };
    await seed({
      'organisations/water': { id: 'water', name: 'Water' },
      'touchpoints/e1': touchpoint({ id: 'e1', ...scoped }),
      'touchpoints/e2': touchpoint({ id: 'e2', ...scoped }),
      'touchpoints/e3': touchpoint({ id: 'e3', ...scoped }),
    });
    const queued = await queueJob('j1', 'restampUnit', 'water');
    const opts = { chunkSize: CHUNK_SIZE };

    await handleJobWritten('j1', undefined, queued, opts);
    await handleJobWritten('j1', queued, await readJob('j1'), opts);
    // The first event again, delivered after the job has moved on.
    await handleJobWritten('j1', undefined, queued, opts);

    const job = await readJob('j1');
    expect(job).toMatchObject({ state: 'running', stage: 1, step: 2, processed: 3 });
    expect(job && 'cursor' in job).toBe(false);
  });

  it('a job that throws is marked failed', async () => {
    const queued = await queueJob('j1', 'restampUnit');

    await expect(
      handleJobWritten('j1', undefined, queued, { chunkSize: CHUNK_SIZE }),
    ).resolves.toBeUndefined();

    const job = await readJob('j1');
    expect(job).toMatchObject({ state: 'failed', step: 0 });
    expect(job?.error).toEqual(expect.any(String));
  });
  it('a finished job expires a week after it ends, and a running one never does', async () => {
    await seed({ 'organisations/water': { id: 'water', name: 'Water' } });
    const queued = await queueJob('j1', 'restampUnit', 'water');

    await handleJobWritten('j1', undefined, queued, { chunkSize: CHUNK_SIZE });
    expect((await read('backgroundJobs/j1'))?.expireAt).toBeUndefined();
    const done = await runJob('j1');

    expect(done?.state).toBe('done');
    expectExpiryInAWeek(await read('backgroundJobs/j1'));
  });

  it('a failed job expires a week after it fails', async () => {
    const queued = await queueJob('j1', 'restampUnit');

    await handleJobWritten('j1', undefined, queued, { chunkSize: CHUNK_SIZE });

    expectExpiryInAWeek(await read('backgroundJobs/j1'));
  });
});

describe('startBackfill', () => {
  const now = '2026-11-30T10:00:00.000Z';

  it('startBackfill rejects a non-admin', async () => {
    await seed({
      'staff/s1': { id: 's1', email: 'ann@example.com', permissionIds: ['perm_staff'] },
    });

    for (const email of ['ann@example.com', 'nobody@example.com', undefined]) {
      const rejected = startBackfill(email, now);
      await expect(rejected, String(email)).rejects.toBeInstanceOf(HttpsError);
      await expect(rejected, String(email)).rejects.toMatchObject({ code: 'permission-denied' });
    }
    expect((await db.collection('backgroundJobs').get()).empty).toBe(true);
  });

  it('startBackfill queues a job for an admin', async () => {
    await seed({
      'staff/s2': { id: 's2', email: 'boss@example.com', permissionIds: ['perm_admin'] },
    });

    const { jobId } = await startBackfill('boss@example.com', now);

    expect(await readJob(jobId)).toEqual({
      kind: 'backfill',
      state: 'queued',
      stage: 0,
      step: 0,
      processed: 0,
      createdBy: 's2',
      createdAt: now,
      updatedAt: now,
    });
  });
});
