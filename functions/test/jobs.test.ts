import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionItem, Engagement, LevelHistoryEntry } from '@/types';
import { actionDigestRow, levelHistoryDigestRow, touchpointDigestRow } from '@/utils/crmDerived';
import type { CrmJob, CrmJobKind } from '@/utils/crmJobs';
import { db } from '../src/admin';
import { handleJobWritten, startBackfill } from '../src/jobs';
import type { DigestWriter } from '../src/recompute';
import { clearFirestore } from './setup';

const CHUNK_SIZE = 2;
const MAX_RUNS = 20;

const seed = (docs: Record<string, object>): Promise<unknown> =>
  Promise.all(Object.entries(docs).map(([path, data]) => db.doc(path).set(data)));

const read = async (path: string): Promise<Record<string, unknown> | undefined> =>
  (await db.doc(path).get()).data();

const readJob = async (id: string): Promise<CrmJob | undefined> =>
  (await db.doc(`crmJobs/${id}`).get()).data() as CrmJob | undefined;

const isActive = (job?: CrmJob): job is CrmJob =>
  !!job && (job.state === 'queued' || job.state === 'running');

// No trigger fires in the tests, so this replays each job write as onCrmJobWritten would see it.
const runJob = async (
  id: string,
  opts: Parameters<typeof handleJobWritten>[3] = {},
): Promise<CrmJob | undefined> => {
  let before: CrmJob | undefined;
  let after = await readJob(id);
  for (let run = 0; run < MAX_RUNS && isActive(after); run += 1) {
    await handleJobWritten(id, before, after, { chunkSize: CHUNK_SIZE, ...opts });
    before = after;
    after = await readJob(id);
  }
  return after;
};

const queueJob = async (id: string, kind: CrmJobKind, subjectId?: string): Promise<CrmJob> => {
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
  await db.doc(`crmJobs/${id}`).set(job);
  return job as unknown as CrmJob;
};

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
  dueDate: '2026-11-20',
  ownerId: 'u1',
  stakeholderIds: ['p1'],
  createdAt: '2026-11-01',
  createdBy: 'u1',
  ...over,
});

beforeEach(async () => {
  await clearFirestore();
});

describe('handleJobWritten', () => {
  it('backfill reaches done and fills derived fields, digests and syncAt', async () => {
    const first = touchpoint({
      id: 'e1',
      stakeholderIds: ['p1'],
      fields: { f1: ['a', 'b'], f2: ['c'] },
    });
    const second = touchpoint({ id: 'e2', date: '2026-11-10', stakeholderIds: ['p1'] });
    // Stored before open flags existed, so only the actions stage can give it one.
    const legacyAction = action({ id: 'a1', touchpointId: 'e1' });
    const entry: LevelHistoryEntry = {
      id: 'h1',
      subjectType: 'stakeholder',
      subjectId: 'p1',
      level: 'relationship',
      to: 3,
      changedAt: '2026-11-02T09:00:00Z',
      changedBy: 'u1',
    };
    await seed({
      'clients/water': { id: 'water', name: 'Water' },
      // No touchpoint names this unit, so no recompute writes it and only the stamp pass can.
      'clients/quiet': { id: 'quiet', name: 'Quiet' },
      'stakeholders/p1': { id: 'p1', fullName: 'Ann', clientId: 'water' },
      'projects/pr1': { id: 'pr1', name: 'Bid', stakeholderIds: ['p1'], involvedAt: '2026-12-01' },
      'engagements/e1': first,
      'engagements/e2': second,
      'actions/a1': legacyAction,
      'levelHistory/h1': entry,
      'crmDigests/touchpoints_2020-01-01': {
        kind: 'touchpoints',
        day: '2020-01-01',
        rows: { gone: { id: 'gone', date: '2020-01-01' } },
      },
      'crmDigests/touchpoints_2026-11-03': {
        kind: 'touchpoints',
        day: '2026-11-03',
        rows: { ghost: { id: 'ghost', date: '2026-11-03' } },
      },
    });
    await queueJob('j1', 'backfill');

    const job = await runJob('j1');

    expect(job).toMatchObject({ state: 'done', stage: 7, processed: 12 });
    expect(job && 'cursor' in job).toBe(false);
    expect(await read('engagements/e1')).toMatchObject({
      unitIds: ['water'],
      scopeIds: ['water'],
      hasOpenActions: true,
      answeredFieldIds: ['f1', 'f2'],
      multiValuedFieldIds: ['f1'],
    });
    expect(await read('engagements/e2')).toMatchObject({
      unitIds: ['water'],
      scopeIds: ['water'],
      hasOpenActions: false,
      answeredFieldIds: [],
      multiValuedFieldIds: [],
    });
    expect(await read('actions/a1')).toMatchObject({
      open: true,
      unitIds: ['water'],
      scopeIds: ['water'],
      touchpointSubject: 'Intro',
    });
    expect(await read('stakeholders/p1')).toMatchObject({
      firstTouchpointAt: '2026-11-03',
      lastTouchpointAt: '2026-11-10',
      nextStepDueAt: '2026-11-20',
    });
    expect((await read('clients/water'))?.lastTouchpointAt).toBe('2026-11-10');
    expect(await read('projects/pr1')).toMatchObject({ influenced: true, approvedRevenue: 0 });
    for (const path of ['clients/water', 'clients/quiet', 'stakeholders/p1', 'projects/pr1']) {
      expect((await read(path))?.syncAt, path).toBeInstanceOf(Timestamp);
    }

    expect((await read('crmDigests/touchpoints_2026-11-03'))?.rows).toEqual({
      e1: touchpointDigestRow(first),
    });
    expect((await read('crmDigests/touchpoints_2026-11-10'))?.rows).toEqual({
      e2: touchpointDigestRow(second),
    });
    expect((await read('crmDigests/actions_2026-11-20'))?.rows).toEqual({
      a1: actionDigestRow(legacyAction),
    });
    expect((await read('crmDigests/levelHistory_2026-11-02'))?.rows).toEqual({
      h1: levelHistoryDigestRow(entry),
    });
    expect((await db.doc('crmDigests/touchpoints_2020-01-01').get()).exists).toBe(false);
  });

  it('backfill stamps a reference document whose syncAt is a map', async () => {
    // An old full write can turn the Timestamp into a plain map, which the delta query can't order.
    await seed({
      'clients/quiet': { id: 'quiet', name: 'Quiet', syncAt: { seconds: 1, nanoseconds: 0 } },
    });
    await queueJob('j1', 'backfill');

    const job = await runJob('j1');

    expect(job).toMatchObject({ state: 'done' });
    expect((await read('clients/quiet'))?.syncAt).toBeInstanceOf(Timestamp);
  });

  it('a failing digest write leaves the backfill to finish its later stages', async () => {
    const created = touchpoint({ id: 'e1', stakeholderIds: ['p1'] });
    const entry: LevelHistoryEntry = {
      id: 'h1',
      subjectType: 'stakeholder',
      subjectId: 'p1',
      level: 'relationship',
      to: 3,
      changedAt: '2026-11-02T09:00:00Z',
      changedBy: 'u1',
    };
    await seed({
      'clients/water': { id: 'water', name: 'Water' },
      'stakeholders/p1': { id: 'p1', fullName: 'Ann', clientId: 'water' },
      'projects/pr1': { id: 'pr1', name: 'Bid', stakeholderIds: ['p1'], involvedAt: '2026-12-01' },
      'engagements/e1': created,
      'actions/a1': action({ id: 'a1', touchpointId: 'e1' }),
      'levelHistory/h1': entry,
    });
    await queueJob('j1', 'backfill');
    const digestWriter = vi.fn<DigestWriter>(() => Promise.reject(new Error('digest over 1 MiB')));

    const job = await runJob('j1', { digestWriter });

    expect(job).toMatchObject({ state: 'done', stage: 7 });
    expect(job && 'error' in job).toBe(false);
    expect(digestWriter.mock.calls).toEqual([
      ['touchpoints', 'e1', {}],
      ['actions', 'a1', {}],
      ['levelHistory', 'h1', {}],
    ]);
    // The people, unit and project stages still ran.
    expect(await read('stakeholders/p1')).toMatchObject({
      lastTouchpointAt: '2026-11-03',
      nextStepDueAt: '2026-11-20',
    });
    expect((await read('clients/water'))?.lastTouchpointAt).toBe('2026-11-03');
    expect(await read('projects/pr1')).toMatchObject({ influenced: true, approvedRevenue: 0 });
    expect((await db.collection('crmDigests').get()).empty).toBe(true);
  });

  it('a late replay of the digest-clearing step keeps the rebuilt digests', async () => {
    const first = touchpoint({ id: 'e1', stakeholderIds: [] });
    const second = touchpoint({ id: 'e2', date: '2026-11-10', stakeholderIds: [] });
    await seed({
      'clients/water': { id: 'water', name: 'Water' },
      'engagements/e1': first,
      'engagements/e2': second,
      'crmDigests/touchpoints_2020-01-01': { kind: 'touchpoints', day: '2020-01-01', rows: {} },
    });
    const queued = await queueJob('j1', 'backfill');
    const finished = await runJob('j1');
    expect(finished).toMatchObject({ state: 'done' });

    // The step-0 event again: before undefined, after the job as first queued.
    await handleJobWritten('j1', undefined, queued, { chunkSize: CHUNK_SIZE });

    expect((await read('crmDigests/touchpoints_2026-11-03'))?.rows).toEqual({
      e1: touchpointDigestRow(first),
    });
    expect((await read('crmDigests/touchpoints_2026-11-10'))?.rows).toEqual({
      e2: touchpointDigestRow(second),
    });
    expect(await readJob('j1')).toEqual(finished);
  });

  it('restampUnit rewrites scopeIds across several chunks', async () => {
    const staleScope = { unitIds: ['water'], scopeIds: ['group', 'uk', 'water'] };
    // Water has moved from uk to eu.
    await seed({
      'clients/group': { id: 'group', name: 'Group' },
      'clients/uk': { id: 'uk', name: 'UK', parentId: 'group' },
      'clients/eu': { id: 'eu', name: 'EU', parentId: 'group' },
      'clients/water': { id: 'water', name: 'Water', parentId: 'eu' },
      'clients/rail': { id: 'rail', name: 'Rail', parentId: 'uk' },
      ...Object.fromEntries(
        ['e1', 'e2', 'e3', 'e4', 'e5'].map((id) => [
          `engagements/${id}`,
          touchpoint({ id, ...staleScope }),
        ]),
      ),
      'engagements/other': touchpoint({
        id: 'other',
        clientId: 'rail',
        unitIds: ['rail'],
        scopeIds: ['group', 'rail', 'uk'],
      }),
      'actions/a1': action({ id: 'a1', clientId: 'water', stakeholderIds: [], ...staleScope }),
    });
    await queueJob('j1', 'restampUnit', 'water');

    const job = await runJob('j1');

    // Five touchpoints in chunks of two take three steps, then one for the action.
    expect(job).toMatchObject({ state: 'done', stage: 1, step: 4, processed: 6 });
    for (const id of ['e1', 'e2', 'e3', 'e4', 'e5']) {
      expect((await read(`engagements/${id}`))?.scopeIds, id).toEqual(['eu', 'group', 'water']);
    }
    expect((await read('actions/a1'))?.scopeIds).toEqual(['eu', 'group', 'water']);
    expect((await read('engagements/other'))?.scopeIds).toEqual(['group', 'rail', 'uk']);
  });

  it("meetingType recomputes the first meeting of the type's people", async () => {
    await seed({
      'configurations/master/touchpointTypes/meeting': {
        id: 'meeting',
        name: 'Meeting',
        order: 1,
        attrs: { countsAsMeeting: true },
      },
      'stakeholders/p1': { id: 'p1', fullName: 'Ann', clientId: 'water' },
      'engagements/e1': touchpoint({ id: 'e1', typeId: 'meeting', stakeholderIds: ['p1'] }),
    });
    await queueJob('j1', 'meetingType', 'meeting');

    const job = await runJob('j1');

    expect(job).toMatchObject({ state: 'done', processed: 1 });
    expect((await read('stakeholders/p1'))?.firstMeetingAt).toBe('2026-11-03');
  });

  it('a duplicate event for an old step does nothing', async () => {
    const scoped = { unitIds: ['water'], scopeIds: ['water'] };
    await seed({
      'clients/water': { id: 'water', name: 'Water' },
      'engagements/e1': touchpoint({ id: 'e1', ...scoped }),
      'engagements/e2': touchpoint({ id: 'e2', ...scoped }),
      'engagements/e3': touchpoint({ id: 'e3', ...scoped }),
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
    expect((await db.collection('crmJobs').get()).empty).toBe(true);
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
