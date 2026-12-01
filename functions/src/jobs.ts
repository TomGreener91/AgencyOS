import {
  FieldPath,
  FieldValue,
  type DocumentReference,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type WhereFilterOp,
} from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError } from 'firebase-functions/v2/https';
import type { Engagement, LevelHistoryEntry, Staff } from '@/types';
import { fieldAnswerIds, SYNC_FIELD, type ReferenceCollection } from '@/utils/crmDerived';
import {
  advanceJob,
  JOB_CHUNK_SIZE,
  jobStages,
  shouldRunJob,
  type CrmJob,
  type CrmJobKind,
  type JobStage,
} from '@/utils/crmJobs';
import { levelDirection } from '@/utils/levels';
import { isAdminStaff } from '@/utils/permissions';
import { syncAtMillis } from '@/utils/referenceSync';
import { db } from './admin';
import {
  recomputeAction,
  recomputePeople,
  recomputeProjects,
  recomputeTouchpoint,
  recomputeUnits,
} from './recompute';
import { stampSync, writeIfChanged } from './writes';

// Documents a chunk works on at once, so a full chunk never fans out all its reads in one go.
const PARALLEL_LIMIT = 10;
// Documents read per getAll call.
const GET_ALL_LIMIT = 100;

const jobs = () => db.collection('crmJobs');

const unique = (ids: readonly string[]): string[] => [...new Set(ids)];

const slices = <T>(items: readonly T[], size: number): T[][] => {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
};

// Stops handing out items after the first failure, waits for those in flight, then rethrows it.
const forEachLimited = async <T>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<unknown>,
): Promise<void> => {
  let next = 0;
  let failure: { error: unknown } | undefined;
  const worker = async (): Promise<void> => {
    while (!failure && next < items.length) {
      const item = items[next];
      next += 1;
      try {
        await task(item);
      } catch (error) {
        failure ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failure) throw failure.error;
};

// The recompute helpers work on all their ids in parallel, so each call gets at most PARALLEL_LIMIT.
const recomputeLimited = async (
  ids: readonly string[],
  recompute: (ids: readonly string[]) => Promise<void>,
): Promise<void> => {
  for (const group of slices(unique(ids), PARALLEL_LIMIT)) await recompute(group);
};

const readAll = async (collection: string, ids: readonly string[]): Promise<DocumentSnapshot[]> => {
  const refs = unique(ids).map((id) => db.collection(collection).doc(id));
  const snaps: DocumentSnapshot[] = [];
  for (const group of slices(refs, GET_ALL_LIMIT)) snaps.push(...(await db.getAll(...group)));
  return snaps;
};

// A missing or malformed stamp (a map from an old full write) is invisible to the delta query.
const lacksSyncStamp = (snap: DocumentSnapshot): boolean =>
  syncAtMillis(snap.get(SYNC_FIELD)) === undefined;

// A recompute stamps only when a value changed, so this stamps the reference documents it left bare.
const stampUnsynced = async (
  collection: ReferenceCollection,
  ids: readonly string[],
): Promise<void> => {
  const unsynced = (await readAll(collection, ids)).filter(
    (snap) => snap.exists && lacksSyncStamp(snap),
  );
  await forEachLimited(unsynced, PARALLEL_LIMIT, (snap) => stampSync(snap.ref));
};

const idsWithoutSync = (docs: readonly QueryDocumentSnapshot[]): string[] =>
  docs.filter(lacksSyncStamp).map((doc) => doc.id);

type StageTask = (docs: readonly QueryDocumentSnapshot[], stage: JobStage) => Promise<void>;

const restampReferences =
  (
    collection: ReferenceCollection,
    recompute: (ids: readonly string[]) => Promise<void>,
  ): StageTask =>
  async (docs) => {
    await recomputeLimited(
      docs.map((doc) => doc.id),
      recompute,
    );
    await stampUnsynced(collection, idsWithoutSync(docs));
  };

const restampPeople = restampReferences('stakeholders', recomputePeople);

const STAGE_TASKS: Record<JobStage['task'], StageTask> = {
  touchpoint: async (docs) => {
    const unitIds: string[] = [];
    await forEachLimited(docs, PARALLEL_LIMIT, async (doc) => {
      const stored = doc.data() as Partial<Engagement>;
      unitIds.push(...(stored.unitIds ?? []));
      const restamped = await recomputeTouchpoint(doc.id);
      if (!restamped) return;
      unitIds.push(...restamped.unitIds);
      // recomputeTouchpoint never writes the answer ids, so the chunk's copy is current for them.
      await writeIfChanged(doc.ref, doc.data(), fieldAnswerIds(stored.fields), { stamp: false });
    });
    await recomputeLimited(unitIds, recomputeUnits);
  },
  action: (docs) => forEachLimited(docs, PARALLEL_LIMIT, (doc) => recomputeAction(doc.id)),
  openActions: (docs) => forEachLimited(docs, PARALLEL_LIMIT, (doc) => recomputeTouchpoint(doc.id)),
  // Entries written before direction existed get it here; the client sets it on new ones.
  levelHistory: (docs) =>
    forEachLimited(docs, PARALLEL_LIMIT, async (doc) => {
      const entry = doc.data() as Partial<LevelHistoryEntry>;
      if (typeof entry.to !== 'number') return;
      const direction = levelDirection(entry.from, entry.to);
      await writeIfChanged(doc.ref, doc.data(), { direction }, { stamp: false });
    }),
  person: async (docs, stage) => {
    if (stage.collection === 'stakeholders') return restampPeople(docs, stage);
    // Over touchpoints (a meetingType job), the people are the ones those touchpoints list.
    const personIds = docs.flatMap(
      (doc) => (doc.data() as Partial<Engagement>).stakeholderIds?.filter((id) => !!id) ?? [],
    );
    await recomputeLimited(personIds, recomputePeople);
    await stampUnsynced('stakeholders', personIds);
  },
  unit: restampReferences('clients', recomputeUnits),
  project: restampReferences('projects', recomputeProjects),
};

// Kinds left out (backfill, restampFieldsAll) read the whole collection.
const SUBJECT_FILTERS: Partial<Record<CrmJobKind, { field: string; op: WhereFilterOp }>> = {
  restampUnit: { field: 'scopeIds', op: 'array-contains' },
  restampPerson: { field: 'stakeholderIds', op: 'array-contains' },
  meetingType: { field: 'typeId', op: '==' },
  restampFieldsPerson: { field: 'stakeholderIds', op: 'array-contains' },
  restampFieldsUnit: { field: 'scopeIds', op: 'array-contains' },
};

const readChunk = (job: CrmJob, stage: JobStage, chunkSize: number): Promise<QuerySnapshot> => {
  let query = db.collection(stage.collection).orderBy(FieldPath.documentId());
  const filter = SUBJECT_FILTERS[job.kind];
  if (filter) {
    if (!job.subjectId) throw new Error(`A ${job.kind} job has no subjectId.`);
    query = query.where(filter.field, filter.op, job.subjectId);
  }
  if (job.cursor) query = query.startAfter(job.cursor);
  return query.limit(chunkSize).get();
};

// A job event can arrive late or twice, so work runs only while the stored job is still at its step.
const isAtStep = (stored: DocumentSnapshot, step: number): boolean => {
  const state: unknown = stored.get('state');
  return stored.get('step') === step && (state === 'queued' || state === 'running');
};

// Writes only while the stored job is still at this step, so an event for an old step writes nothing.
const updateAtStep = (
  ref: DocumentReference,
  step: number,
  update: Record<string, unknown>,
): Promise<void> =>
  db.runTransaction(async (tx) => {
    if (!isAtStep(await tx.get(ref), step)) return;
    tx.update(ref, update);
  });

const advanceUpdate = (
  job: CrmJob,
  chunk: QuerySnapshot,
  chunkSize: number,
): Record<string, unknown> => {
  const next = advanceJob(
    job,
    { count: chunk.size, lastId: chunk.docs.at(-1)?.id },
    chunkSize,
    new Date().toISOString(),
  );
  return {
    state: next.state,
    stage: next.stage,
    step: next.step,
    processed: next.processed,
    cursor: next.cursor ?? FieldValue.delete(),
    updatedAt: next.updatedAt,
  };
};

/** Processes one chunk of a queued or running job and advances it, so each job write runs the next chunk. */
export async function handleJobWritten(
  id: string,
  before?: CrmJob,
  after?: CrmJob,
  opts: { chunkSize?: number } = {},
): Promise<void> {
  if (!after || !shouldRunJob(before, after)) return;
  const chunkSize = opts.chunkSize ?? JOB_CHUNK_SIZE;
  const ref = jobs().doc(id);
  try {
    // Skips most stale work up front. updateAtStep still guards the writes that follow.
    if (!isAtStep(await ref.get(), after.step)) return;
    const stage = jobStages(after.kind)[after.stage];
    if (!stage) throw new Error(`A ${after.kind} job has no stage ${after.stage}.`);
    const chunk = await readChunk(after, stage, chunkSize);
    await STAGE_TASKS[stage.task](chunk.docs, stage);
    await updateAtStep(ref, after.step, advanceUpdate(after, chunk, chunkSize));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error('CRM job failed', {
      jobId: id,
      kind: after.kind,
      stage: after.stage,
      step: after.step,
      error: message,
    });
    // Not rethrown: the job records its own failure, and a retry would fail the same way.
    await updateAtStep(ref, after.step, {
      state: 'failed',
      error: message,
      updatedAt: new Date().toISOString(),
    });
  }
}

/** Queues a full rebuild of the CRM's derived and backfilled fields, for an admin caller only. */
export async function startBackfill(
  callerEmail: string | undefined,
  now: string,
): Promise<{ jobId: string }> {
  const denied = new HttpsError('permission-denied', 'Only an admin can rebuild CRM derived data.');
  if (!callerEmail) throw denied;
  const found = await db.collection('staff').where('email', '==', callerEmail).limit(1).get();
  const staffDoc = found.docs[0];
  if (!staffDoc || !isAdminStaff({ ...staffDoc.data(), id: staffDoc.id } as Staff)) throw denied;
  const job: Omit<CrmJob, 'id'> = {
    kind: 'backfill',
    state: 'queued',
    stage: 0,
    step: 0,
    processed: 0,
    createdBy: staffDoc.id,
    createdAt: now,
    updatedAt: now,
  };
  const ref = await jobs().add(job);
  return { jobId: ref.id };
}
