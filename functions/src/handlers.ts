import type { ActionItem, Organisation, Touchpoint, Project, Person } from '@/types';
import type { ConfigItem, CustomFieldDefinition } from '@/types/config';
import {
  actionEffects,
  fieldDefinitionChanged,
  fieldsChanged,
  influenceInputsChanged,
  isDerivedOnlyChange,
  meetingFlagChanged,
  movedParent,
  movedUnit,
  needsSyncStamp,
  touchpointEffects,
  type ReferenceCollection,
} from '@/utils/crmDerived';
import type { BackgroundJob, BackgroundJobKind } from '@/utils/backgroundJobs';
import { db } from './admin';
import {
  recomputeAction,
  recomputePeople,
  recomputeProjects,
  recomputeProjectsOfPeople,
  recomputeTouchpoint,
  recomputeUnits,
  refreshActionSubjects,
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

const queueJob = async (
  kind: BackgroundJobKind,
  subjectId: string,
  eventId?: string,
): Promise<void> => {
  const now = new Date().toISOString();
  const job: Omit<BackgroundJob, 'id'> = {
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
  const jobs = db.collection('backgroundJobs');
  // A re-delivered event carries the same id, so it maps to the job it already queued.
  if (eventId) await createIfAbsent(jobs.doc(`${kind}_${subjectId}_${eventId}`), job);
  else await jobs.add(job);
};

/** Recomputes a touchpoint's derived fields, its people, units and their projects, and its actions. */
export async function handleTouchpointWritten(
  id: string,
  before?: Touchpoint,
  after?: Touchpoint,
): Promise<void> {
  if (isDerivedOnlyChange('touchpoints', before, after)) return;
  // A unit query sees the new unitIds only once recomputeTouchpoint's write has committed.
  const restamped = after ? await recomputeTouchpoint(id) : null;
  const effects = touchpointEffects(before, after, restamped?.unitIds);
  await recomputePeople(effects.personIds);
  await recomputeUnits(effects.unitIds);
  await recomputeProjectsOfPeople(effects.personIds);
  if (effects.subjectChanged) await refreshActionSubjects(id);
}

/** Recomputes an action's own fields, its people's next step and its touchpoints' open flag. */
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
}

/**
 * Stamps a person's missed syncAt. Queues a restamp of their records when they change unit, or of
 * their touchpoints' answer keys when their answers change.
 */
export async function handlePersonWritten(
  id: string,
  before?: Person,
  after?: Person,
  eventId?: string,
): Promise<void> {
  await stampIfMissed('people', id, before, after);
  if (movedUnit(before, after)) await queueJob('restampPerson', id, eventId);
  else if (fieldsChanged(before, after)) await queueJob('restampFieldsPerson', id, eventId);
}

/**
 * Stamps a unit's missed syncAt. Queues a restamp of the records under it when it moves, or of the
 * touchpoints under it when its answers change, since answers are inherited down the tree.
 */
export async function handleUnitWritten(
  id: string,
  before?: Organisation,
  after?: Organisation,
  eventId?: string,
): Promise<void> {
  await stampIfMissed('organisations', id, before, after);
  if (movedParent(before, after)) await queueJob('restampUnit', id, eventId);
  else if (fieldsChanged(before, after)) await queueJob('restampFieldsUnit', id, eventId);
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

/** Queues a restamp of every touchpoint's answer keys when a people or organisation field changes shape. */
export async function handleCustomFieldWritten(
  fieldId: string,
  before?: CustomFieldDefinition,
  after?: CustomFieldDefinition,
  eventId?: string,
): Promise<void> {
  if (fieldDefinitionChanged(before, after)) await queueJob('restampFieldsAll', fieldId, eventId);
}
