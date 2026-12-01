import {
  FieldPath,
  FieldValue,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
} from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import type { ActionItem, Engagement, LevelHistoryEntry, Project, Quote } from '@/types';
import {
  actionDigestRow,
  dayKeyOf,
  derivePersonActivity,
  digestDocId,
  levelHistoryDigestRow,
  scopeFieldsFor,
  SYNC_FIELD,
  touchpointDigestRow,
  type DigestKind,
  type DigestMove,
} from '@/utils/crmDerived';
import { isInfluenced } from '@/utils/pipeline';
import { calculateApprovedProjectBudget } from '@/utils/project';
import { db } from './admin';
import { loadMeetingTypeIds, loadScopeContext, stringField } from './reads';
import { writeIfChanged } from './writes';

// Firestore's cap on the values one array-contains-any filter may list.
const ARRAY_CONTAINS_ANY_LIMIT = 30;

const engagements = () => db.collection('engagements');
const actions = () => db.collection('actions');

const unique = (ids: readonly string[]): string[] => [...new Set(ids)];

const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
};

type StoredDoc = { ref: DocumentReference; data: DocumentData };

const readDoc = async (collection: string, id: string): Promise<StoredDoc | null> => {
  const ref = db.collection(collection).doc(id);
  const data = (await ref.get()).data();
  return data ? { ref, data } : null;
};

/** Restamps a touchpoint's scope and open-actions flag from source, returning its units for the unit roll-ups. */
export async function recomputeTouchpoint(id: string): Promise<{ unitIds: string[] } | null> {
  const stored = await readDoc('engagements', id);
  if (!stored) return null;
  const touchpoint = stored.data as Partial<Engagement>;
  const [ctx, openActions] = await Promise.all([
    loadScopeContext([touchpoint]),
    actions().where('touchpointId', '==', id).where('open', '==', true).limit(1).get(),
  ]);
  const { unitIds, scopeIds } = scopeFieldsFor(touchpoint, ctx);
  await writeIfChanged(
    stored.ref,
    stored.data,
    { scopeIds, unitIds, hasOpenActions: !openActions.empty },
    { stamp: false },
  );
  return { unitIds };
}

/** Restamps an action's open flag, scope and touchpoint subject from source. */
export async function recomputeAction(id: string): Promise<void> {
  const stored = await readDoc('actions', id);
  if (!stored) return;
  const action = stored.data as Partial<ActionItem>;
  const [ctx, touchpoint] = await Promise.all([
    loadScopeContext([action]),
    action.touchpointId ? engagements().doc(action.touchpointId).get() : undefined,
  ]);
  await writeIfChanged(
    stored.ref,
    stored.data,
    {
      open: !action.completedAt,
      ...scopeFieldsFor(action, ctx),
      touchpointSubject: touchpoint ? stringField(touchpoint, 'subject') : undefined,
    },
    { stamp: false },
  );
}

/** Copies a touchpoint's subject onto its linked actions after the subject changes. */
export async function refreshActionSubjects(touchpointId: string): Promise<void> {
  const [touchpoint, linked] = await Promise.all([
    engagements().doc(touchpointId).get(),
    actions().where('touchpointId', '==', touchpointId).get(),
  ]);
  const touchpointSubject = stringField(touchpoint, 'subject');
  await Promise.all(
    linked.docs.map((doc) =>
      writeIfChanged(doc.ref, doc.data(), { touchpointSubject }, { stamp: false }),
    ),
  );
}

const recomputePerson = async (id: string, meetingTypes: ReadonlySet<string>): Promise<void> => {
  const stored = await readDoc('stakeholders', id);
  if (!stored) return;
  const theirs = engagements().where('stakeholderIds', 'array-contains', id);
  const [last, first, firstMeetings, nextStep] = await Promise.all([
    theirs.orderBy('date', 'desc').limit(1).get(),
    theirs.orderBy('date', 'asc').limit(1).get(),
    Promise.all(
      [...meetingTypes].map((typeId) =>
        theirs.where('typeId', '==', typeId).orderBy('date', 'asc').limit(1).get(),
      ),
    ),
    actions()
      .where('stakeholderIds', 'array-contains', id)
      .where('open', '==', true)
      .orderBy('dueDate', 'asc')
      .limit(1)
      .get(),
  ]);
  // The query results hold every extreme the shared derivation needs, so it runs on them alone.
  const activity = derivePersonActivity(
    id,
    [last, first, ...firstMeetings].flatMap((result) =>
      result.docs.map((doc) => doc.data() as Engagement),
    ),
    nextStep.docs.map((doc) => doc.data() as ActionItem),
    (typeId) => !!typeId && meetingTypes.has(typeId),
  );
  await writeIfChanged(
    stored.ref,
    stored.data,
    {
      lastTouchpointAt: activity.lastTouchpointAt,
      nextStepDueAt: activity.nextStepDueAt,
      firstTouchpointAt: activity.firstTouchpointAt,
      firstMeetingAt: activity.firstMeetingAt,
    },
    { stamp: true },
  );
};

/** Recomputes each person's first, last and first-meeting touchpoint and next step due date. */
export async function recomputePeople(ids: readonly string[]): Promise<void> {
  const personIds = unique(ids);
  if (personIds.length === 0) return;
  const meetingTypes = await loadMeetingTypeIds();
  await Promise.all(personIds.map((id) => recomputePerson(id, meetingTypes)));
}

const recomputeUnit = async (id: string): Promise<void> => {
  const stored = await readDoc('clients', id);
  if (!stored) return;
  const latest = await engagements()
    .where('unitIds', 'array-contains', id)
    .orderBy('date', 'desc')
    .limit(1)
    .get();
  const lastTouchpointAt = latest.empty ? undefined : stringField(latest.docs[0], 'date');
  await writeIfChanged(stored.ref, stored.data, { lastTouchpointAt }, { stamp: true });
};

/** Recomputes each organisation unit's last touchpoint date from the touchpoints that include it. */
export async function recomputeUnits(ids: readonly string[]): Promise<void> {
  await Promise.all(unique(ids).map(recomputeUnit));
}

const influencingTouchpoints = async (
  project: Pick<Project, 'involvedAt' | 'stakeholderIds'>,
): Promise<Engagement[]> => {
  const { involvedAt } = project;
  const people = unique(project.stakeholderIds ?? []);
  if (!involvedAt || people.length === 0) return [];
  for (const group of chunks(people, ARRAY_CONTAINS_ANY_LIMIT)) {
    const found = await engagements()
      .where('stakeholderIds', 'array-contains-any', group)
      .where('date', '<=', involvedAt)
      .limit(1)
      .get();
    if (!found.empty) return found.docs.map((doc) => doc.data() as Engagement);
  }
  return [];
};

const recomputeProject = async (id: string): Promise<void> => {
  const stored = await readDoc('projects', id);
  if (!stored) return;
  const project = { ...stored.data, id } as Project;
  const [touchpoints, versions] = await Promise.all([
    influencingTouchpoints(project),
    db.collectionGroup('versions').where('projectId', '==', id).get(),
  ]);
  await writeIfChanged(
    stored.ref,
    stored.data,
    {
      influenced: isInfluenced(project, touchpoints),
      approvedRevenue: calculateApprovedProjectBudget(
        versions.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Quote),
      ),
    },
    { stamp: true },
  );
};

/** Recomputes each project's influenced flag and approved revenue from its touchpoints and quote versions. */
export async function recomputeProjects(ids: readonly string[]): Promise<void> {
  await Promise.all(unique(ids).map(recomputeProject));
}

/** Recomputes the projects that list any of these people, whose influenced flag a touchpoint may change. */
export async function recomputeProjectsOfPeople(personIds: readonly string[]): Promise<void> {
  const results = await Promise.all(
    unique(personIds).map((id) =>
      db.collection('projects').where('stakeholderIds', 'array-contains', id).select().get(),
    ),
  );
  await recomputeProjects(results.flatMap((result) => result.docs.map((doc) => doc.id)));
}

type DigestSource = {
  collection: string;
  dateField: string;
  row: (record: DocumentData) => Record<string, unknown>;
};

const DIGEST_SOURCES: Record<DigestKind, DigestSource> = {
  touchpoints: {
    collection: 'engagements',
    dateField: 'date',
    row: (record) => touchpointDigestRow(record as Engagement),
  },
  actions: {
    collection: 'actions',
    dateField: 'dueDate',
    row: (record) => actionDigestRow(record as ActionItem),
  },
  levelHistory: {
    collection: 'levelHistory',
    dateField: 'changedAt',
    row: (record) => levelHistoryDigestRow(record as LevelHistoryEntry),
  },
};

/** Gives the day a source record's digest row belongs on, or none when it has no date. */
export function digestDayOf(kind: DigestKind, snap: DocumentSnapshot): string | undefined {
  // dayKeyOf needs a date, so a source without one gets no row anywhere.
  const date = stringField(snap, DIGEST_SOURCES[kind].dateField);
  return date ? dayKeyOf(date) : undefined;
}

/** Writes one record's digest row; the job runner takes one so a test can make it fail. */
export type DigestWriter = (kind: DigestKind, id: string, move: DigestMove) => Promise<void>;

/** Upserts a record's slim row into its current day's digest and removes it from days it has left. */
export async function syncDigestRow(kind: DigestKind, id: string, move: DigestMove): Promise<void> {
  const source = DIGEST_SOURCES[kind];
  const snap = await db.collection(source.collection).doc(id).get();
  const data = snap.data();
  const day = digestDayOf(kind, snap);
  const digest = (digestDay: string) =>
    db.collection('crmDigests').doc(digestDocId(kind, digestDay));
  const batch = db.batch();
  let writes = 0;

  if (data && day) {
    // merge: true would deep-merge into rows.<id> and keep fields the record has since lost, so
    // mergeFields replaces that one row whole and leaves the day's other rows alone.
    batch.set(
      digest(day),
      {
        kind,
        day,
        [SYNC_FIELD]: FieldValue.serverTimestamp(),
        rows: { [id]: source.row({ ...data, id }) },
      },
      { mergeFields: ['kind', 'day', SYNC_FIELD, new FieldPath('rows', id)] },
    );
    writes += 1;
  }

  const staleDays = new Set<string>();
  if (move.removeDay && move.removeDay !== day) staleDays.add(move.removeDay);
  if (!data && move.upsertDay) staleDays.add(move.upsertDay);
  for (const staleDay of staleDays) {
    batch.set(
      digest(staleDay),
      // kind and day keep the document well-formed when the day had no digest yet.
      {
        kind,
        day: staleDay,
        [SYNC_FIELD]: FieldValue.serverTimestamp(),
        rows: { [id]: FieldValue.delete() },
      },
      { merge: true },
    );
    writes += 1;
  }

  if (writes > 0) await batch.commit();
}

/**
 * Syncs a digest row but logs a failure instead of throwing. A day past Firestore's 1 MiB document
 * limit (about 5,000 rows) fails on every retry, and nothing reads digests until Insights moves to them.
 */
export async function syncDigestRowOrLog(
  kind: DigestKind,
  id: string,
  move: DigestMove,
  opts: { day?: string; write?: DigestWriter } = {},
): Promise<void> {
  try {
    await (opts.write ?? syncDigestRow)(kind, id, move);
  } catch (error) {
    logger.error('CRM digest row failed', {
      kind,
      day: opts.day ?? move.upsertDay,
      removeDay: move.removeDay,
      id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
