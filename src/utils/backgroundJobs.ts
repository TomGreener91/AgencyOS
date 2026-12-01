export type BackgroundJobKind =
  | 'backfill'
  | 'restampUnit'
  | 'restampPerson'
  | 'meetingType'
  | 'restampFieldsPerson'
  | 'restampFieldsUnit'
  | 'restampFieldsAll';

export type JobStage = {
  collection: 'touchpoints' | 'actions' | 'people' | 'organisations' | 'projects';
  task: 'touchpoint' | 'action' | 'openActions' | 'person' | 'unit' | 'project';
};

export type BackgroundJob = {
  id: string;
  kind: BackgroundJobKind;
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
  { collection: 'touchpoints', task: 'touchpoint' },
  { collection: 'actions', task: 'action' },
];

const STAGES: Record<BackgroundJobKind, readonly JobStage[]> = {
  backfill: [
    { collection: 'touchpoints', task: 'touchpoint' },
    { collection: 'actions', task: 'action' },
    { collection: 'touchpoints', task: 'openActions' },
    { collection: 'people', task: 'person' },
    { collection: 'organisations', task: 'unit' },
    { collection: 'projects', task: 'project' },
  ],
  restampUnit: RESTAMP_STAGES,
  restampPerson: RESTAMP_STAGES,
  meetingType: [{ collection: 'touchpoints', task: 'person' }],
  restampFieldsPerson: [{ collection: 'touchpoints', task: 'touchpoint' }],
  restampFieldsUnit: [{ collection: 'touchpoints', task: 'touchpoint' }],
  restampFieldsAll: [{ collection: 'touchpoints', task: 'touchpoint' }],
};

/** Returns the ordered collection passes a job kind must complete. */
export function jobStages(kind: BackgroundJobKind): readonly JobStage[] {
  return STAGES[kind];
}

/** Computes the job's next persisted state after one processed chunk, without mutating it. */
export function advanceJob(
  job: BackgroundJob,
  chunk: { count: number; lastId?: string },
  chunkSize: number,
  now: string,
): BackgroundJob {
  const base: BackgroundJob = {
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
export function shouldRunJob(before?: BackgroundJob, after?: BackgroundJob): boolean {
  if (!after) return false;
  if (after.state !== 'queued' && after.state !== 'running') return false;
  return !before || before.step !== after.step;
}
