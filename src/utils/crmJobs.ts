export type CrmJobKind =
  | 'backfill'
  | 'restampUnit'
  | 'restampPerson'
  | 'meetingType'
  | 'restampFieldsPerson'
  | 'restampFieldsUnit'
  | 'restampFieldsAll';

export type JobStage = {
  collection: 'engagements' | 'actions' | 'levelHistory' | 'stakeholders' | 'clients' | 'projects';
  task: 'touchpoint' | 'action' | 'openActions' | 'levelHistory' | 'person' | 'unit' | 'project';
};

export type CrmJob = {
  id: string;
  kind: CrmJobKind;
  subjectId?: string;
  state: 'queued' | 'running' | 'done' | 'failed';
  stage: number;
  cursor?: string;
  step: number;
  processed: number;
  error?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

/** Documents processed per job step, sized to stay within a single batched write. */
export const JOB_CHUNK_SIZE = 400;

const RESTAMP_STAGES: readonly JobStage[] = [
  { collection: 'engagements', task: 'touchpoint' },
  { collection: 'actions', task: 'action' },
];

const STAGES: Record<CrmJobKind, readonly JobStage[]> = {
  backfill: [
    { collection: 'engagements', task: 'touchpoint' },
    { collection: 'actions', task: 'action' },
    { collection: 'engagements', task: 'openActions' },
    { collection: 'levelHistory', task: 'levelHistory' },
    { collection: 'stakeholders', task: 'person' },
    { collection: 'clients', task: 'unit' },
    { collection: 'projects', task: 'project' },
  ],
  restampUnit: RESTAMP_STAGES,
  restampPerson: RESTAMP_STAGES,
  meetingType: [{ collection: 'engagements', task: 'person' }],
  restampFieldsPerson: [{ collection: 'engagements', task: 'touchpoint' }],
  restampFieldsUnit: [{ collection: 'engagements', task: 'touchpoint' }],
  restampFieldsAll: [{ collection: 'engagements', task: 'touchpoint' }],
};

/** Returns the ordered collection passes a job kind must complete. */
export function jobStages(kind: CrmJobKind): readonly JobStage[] {
  return STAGES[kind];
}

/** Computes the job's next persisted state after one processed chunk, without mutating it. */
export function advanceJob(
  job: CrmJob,
  chunk: { count: number; lastId?: string },
  chunkSize: number,
  now: string,
): CrmJob {
  const base: CrmJob = {
    ...job,
    state: 'running',
    step: job.step + 1,
    processed: job.processed + chunk.count,
    updatedAt: now,
  };

  if (chunk.count >= chunkSize) return { ...base, cursor: chunk.lastId };

  const nextStage = job.stage + 1;
  if (nextStage < jobStages(job.kind).length) {
    return { ...base, stage: nextStage, cursor: undefined };
  }
  return { ...base, state: 'done', cursor: undefined };
}

/** Decides whether a job write should trigger another processing step, avoiding self-loops. */
export function shouldRunJob(before?: CrmJob, after?: CrmJob): boolean {
  if (!after) return false;
  if (after.state !== 'queued' && after.state !== 'running') return false;
  return !before || before.step !== after.step;
}
