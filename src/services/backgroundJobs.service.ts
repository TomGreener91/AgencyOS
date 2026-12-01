import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/lib/firebase';
import type { BackgroundJob } from '@/utils/backgroundJobs';

/** Asks the backfillDerived callable to queue a full CRM rebuild and returns the job id. */
export const startBackfill = async (): Promise<string> => {
  const callable = httpsCallable<void, { jobId: string }>(functions, 'backfillDerived');
  const result = await callable();
  return result.data.jobId;
};

/** Streams a backgroundJobs document so progress can be shown live; a missing document yields null. */
export const watchJob = (
  id: string,
  onJob: (job: BackgroundJob | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe =>
  onSnapshot(
    doc(db, 'backgroundJobs', id),
    (snapshot) =>
      onJob(snapshot.exists() ? ({ ...snapshot.data(), id: snapshot.id } as BackgroundJob) : null),
    onError,
  );
