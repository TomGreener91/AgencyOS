import type {
  ActionItem,
  Client,
  Engagement,
  LevelHistoryEntry,
  Project,
  Stakeholder,
} from '@/types';
import type { ConfigItem } from '@/types/config';
import {
  actionEffects,
  digestMove,
  influenceInputsChanged,
  isDerivedOnlyChange,
  meetingFlagChanged,
  movedParent,
  movedUnit,
  needsSyncStamp,
  optionalDayKeyOf,
  touchpointEffects,
  type ReferenceCollection,
} from '@/utils/crmDerived';
import type { CrmJob, CrmJobKind } from '@/utils/crmJobs';
import { db } from './admin';
import {
  recomputeAction,
  recomputePeople,
  recomputeProjects,
  recomputeProjectsOfPeople,
  recomputeTouchpoint,
  recomputeUnits,
  refreshActionSubjects,
  syncDigestRowOrLog,
} from './recompute';
import { createIfAbsent, stampSync } from './writes';

// The stamp fires another event, which isDerivedOnlyChange then skips.
const stampIfMissed = async (
  collection: ReferenceCollection,
  id: string,
  before?: Record<string, unknown>,
  after?: Record<string, unknown>,
): Promise<void> => {
  if (needsSyncStamp(collection, before, after)) {
    await stampSync(db.collection(collection).doc(id));
  }
};

const queueJob = async (kind: CrmJobKind, subjectId: string, eventId?: string): Promise<void> => {
  const now = new Date().toISOString();
  const job: Omit<CrmJob, 'id'> = {
    kind,
    subjectId,
    state: 'queued',
    stage: 0,
    step: 0,
    processed: 0,
    createdBy: 'system',
    createdAt: now,
    updatedAt: now,
  };
  const jobs = db.collection('crmJobs');
  // A re-delivered event carries the same id, so it maps to the job it already queued.
  if (eventId) await createIfAbsent(jobs.doc(`${kind}_${subjectId}_${eventId}`), job);
  else await jobs.add(job);
};

/** Recomputes a touchpoint's scope, its people, units and their projects, its actions and digest. */
export async function handleTouchpointWritten(
  id: string,
  before?: Engagement,
  after?: Engagement,
): Promise<void> {
  if (isDerivedOnlyChange('engagements', before, after)) return;
  // A unit query sees the new unitIds only once recomputeTouchpoint's write has committed.
  const restamped = after ? await recomputeTouchpoint(id) : null;
  const effects = touchpointEffects(before, after, restamped?.unitIds);
  await recomputePeople(effects.personIds);
  await recomputeUnits(effects.unitIds);
  await recomputeProjectsOfPeople(effects.personIds);
  if (effects.subjectChanged) await refreshActionSubjects(id);
  await syncDigestRowOrLog('touchpoints', id, effects.digest);
}

/** Recomputes an action's own fields, its people's next step, its touchpoints' open flag and digest. */
export async function handleActionWritten(
  id: string,
  before?: ActionItem,
  after?: ActionItem,
): Promise<void> {
  if (isDerivedOnlyChange('actions', before, after)) return;
  const effects = actionEffects(before, after);
  // The people and touchpoint recomputes query the open flag, so it is restamped first.
  if (after) await recomputeAction(id);
  await recomputePeople(effects.personIds);
  await Promise.all(effects.touchpointIds.map((touchpointId) => recomputeTouchpoint(touchpointId)));
  await syncDigestRowOrLog('actions', id, effects.digest);
}

/** Moves a level history entry's row to the digest for its change date. */
export async function handleLevelHistoryWritten(
  id: string,
  before?: LevelHistoryEntry,
  after?: LevelHistoryEntry,
): Promise<void> {
  const move = digestMove(optionalDayKeyOf(before?.changedAt), optionalDayKeyOf(after?.changedAt));
  await syncDigestRowOrLog('levelHistory', id, move);
}

/** Stamps a person's missed syncAt and queues a restamp of their records when they change unit. */
export async function handleStakeholderWritten(
  id: string,
  before?: Stakeholder,
  after?: Stakeholder,
  eventId?: string,
): Promise<void> {
  await stampIfMissed('stakeholders', id, before, after);
  if (movedUnit(before, after)) await queueJob('restampPerson', id, eventId);
}

/** Stamps a unit's missed syncAt and queues a restamp of the records under it when it moves. */
export async function handleUnitWritten(
  id: string,
  before?: Client,
  after?: Client,
  eventId?: string,
): Promise<void> {
  await stampIfMissed('clients', id, before, after);
  if (movedParent(before, after)) await queueJob('restampUnit', id, eventId);
}

/** Stamps a project's missed syncAt and recomputes influenced when its people or date change. */
export async function handleProjectWritten(
  id: string,
  before?: Project,
  after?: Project,
): Promise<void> {
  await stampIfMissed('projects', id, before, after);
  if (influenceInputsChanged(before, after)) await recomputeProjects([id]);
}

/** Recomputes the project's approved revenue after one of its quote versions changes. */
export async function handleQuoteVersionWritten(projectId: string): Promise<void> {
  await recomputeProjects([projectId]);
}

/** Queues a first-meeting recompute for the type's touchpoints when its meeting flag flips. */
export async function handleTouchpointTypeWritten(
  typeId: string,
  before?: ConfigItem,
  after?: ConfigItem,
  eventId?: string,
): Promise<void> {
  if (meetingFlagChanged(before, after)) await queueJob('meetingType', typeId, eventId);
}
