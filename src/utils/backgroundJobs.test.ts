import { describe, expect, it } from 'vitest';
import { advanceJob, jobStages, shouldRunJob, type BackgroundJob } from './backgroundJobs';

const NOW = '2026-11-30T12:00:00.000Z';

/** Builds a running backfill job at stage 0, step 0, processed 0. */
function job(overrides: Partial<BackgroundJob> = {}): BackgroundJob {
  return {
    id: 'job-1',
    kind: 'backfill',
    state: 'running',
    stage: 0,
    step: 0,
    processed: 0,
    createdBy: 'user-1',
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
    ...overrides,
  };
}

describe('backgroundJobs', () => {
  it('orders the backfill stages so open flags exist before hasOpenActions', () =>
    expect(jobStages('backfill').map((s) => `${s.collection}:${s.task}`)).toEqual([
      'touchpoints:touchpoint',
      'actions:action',
      'touchpoints:openActions',
      'people:person',
      'organisations:unit',
      'projects:project',
    ]));

  it('restamps a moved unit through its touchpoints then actions', () =>
    expect(jobStages('restampUnit').map((s) => s.task)).toEqual(['touchpoint', 'action']));

  it('restamps a moved person through its touchpoints then actions', () =>
    expect(jobStages('restampPerson').map((s) => s.task)).toEqual(['touchpoint', 'action']));

  it('restamps answer keys through one touchpoint stage', () => {
    for (const kind of ['restampFieldsPerson', 'restampFieldsUnit', 'restampFieldsAll'] as const) {
      expect(jobStages(kind).map((s) => `${s.collection}:${s.task}`)).toEqual([
        'touchpoints:touchpoint',
      ]);
    }
  });

  it('recomputes people over touchpoints for a meeting type change', () =>
    expect(jobStages('meetingType')).toEqual([{ collection: 'touchpoints', task: 'person' }]));

  it('keeps the cursor while chunks come back full', () =>
    expect(advanceJob(job({ stage: 1 }), { count: 2, lastId: 'e9' }, 2, NOW)).toMatchObject({
      stage: 1,
      cursor: 'e9',
      step: 1,
      processed: 2,
      state: 'running',
      updatedAt: NOW,
    }));

  it('moves to the next stage on a short chunk, and finishes after the last', () => {
    expect(advanceJob(job({ stage: 1, cursor: 'e9' }), { count: 1 }, 2, NOW)).toMatchObject({
      stage: 2,
      cursor: undefined,
    });
    expect(advanceJob(job({ stage: 6 }), { count: 0 }, 2, NOW).state).toBe('done');
  });

  it('does not mutate its input', () => {
    const input = job({ stage: 1, cursor: 'e1' });
    advanceJob(input, { count: 2, lastId: 'e9' }, 2, NOW);
    expect(input).toEqual(job({ stage: 1, cursor: 'e1' }));
  });

  it('runs only on a new step or a new queued job', () => {
    expect(shouldRunJob(undefined, job({ state: 'queued' }))).toBe(true);
    expect(shouldRunJob(job({ step: 1 }), job({ step: 1 }))).toBe(false);
    expect(shouldRunJob(job({ step: 1 }), job({ step: 2 }))).toBe(true);
    expect(shouldRunJob(job({ step: 2 }), job({ step: 3, state: 'done' }))).toBe(false);
    expect(shouldRunJob(job(), undefined)).toBe(false);
  });
});
