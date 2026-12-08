// Writes a planned CRM change (touchpoints, actions, deletions) inside the caller's transaction.
// Saves are upserts that replace a record's join sets and answers; derived values are never stored.
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import type { ActionItem, ActionUpdateKind, Touchpoint } from '@/types';
import * as t from '../schema';
import { none } from '../values';
import { replaceAnswers, replaceRows, unique, type Tx } from './crm';

/** The records a write set changes, as the browser plans them. */
export type WriteSet = {
  touchpoints: Touchpoint[];
  deleteTouchpointIds: string[];
  actions: ActionItem[];
  deleteActionIds: string[];
};

/** Creates or replaces a touchpoint with its people, staff, projects, tags and field answers. */
async function saveTouchpoint(tx: Tx, record: Touchpoint): Promise<void> {
  const editable = {
    organisationId: record.organisationId,
    date: record.date,
    typeId: none(record.typeId),
    subject: record.subject,
    notes: record.notes,
    externalAttendeeNames: record.externalAttendeeNames,
    links: record.links ?? [],
    alertAcknowledged: record.alertAcknowledged ?? false,
  };
  const now = new Date().toISOString();
  const createdAt = record.createdAt ?? now;
  const updatedAt = record.updatedAt ?? createdAt;
  await tx
    .insert(t.touchpoint)
    .values({
      id: record.id,
      ...editable,
      createdBy: none(record.createdBy),
      createdAt,
      updatedAt,
    })
    .onConflictDoUpdate({ target: t.touchpoint.id, set: { ...editable, updatedAt } });

  const id = record.id;
  const people = unique(record.personIds ?? []);
  const staff = unique(record.internalAttendeeIds);
  const discussed = new Set(record.projectIds ?? []);
  const shown = new Set(record.shownProjectIds ?? []);
  await replaceRows(
    tx,
    t.touchpointPerson,
    t.touchpointPerson.touchpointId,
    id,
    people.map((personId) => ({ touchpointId: id, personId })),
  );
  await replaceRows(
    tx,
    t.touchpointStaff,
    t.touchpointStaff.touchpointId,
    id,
    staff.map((staffId) => ({ touchpointId: id, staffId })),
  );
  await replaceRows(
    tx,
    t.touchpointProject,
    t.touchpointProject.touchpointId,
    id,
    unique([...discussed, ...shown]).map((projectId) => ({
      touchpointId: id,
      projectId,
      discussed: discussed.has(projectId),
      shown: shown.has(projectId),
    })),
  );
  await replaceRows(
    tx,
    t.touchpointTag,
    t.touchpointTag.touchpointId,
    id,
    unique(record.tagIds ?? []).map((tagId) => ({ touchpointId: id, tagId })),
  );
  await replaceAnswers(tx, t.touchpointFieldAnswer, id, record.fields);
}

/** Adds a line to an action's history and returns its id. */
export async function addActionUpdate(
  tx: Tx,
  update: { actionId: string; kind: ActionUpdateKind; body?: string; createdBy: string },
): Promise<string> {
  const id = `au_${randomUUID()}`;
  await tx.insert(t.actionUpdate).values({
    id,
    actionId: update.actionId,
    kind: update.kind,
    body: update.body ?? null,
    createdBy: update.createdBy,
  });
  return id;
}

/** Creates or replaces an action with the people it concerns; completing or reopening one is logged in its history. */
async function saveAction(tx: Tx, record: ActionItem, changedBy: string): Promise<void> {
  const [before] = await tx
    .select({ completedAt: t.action.completedAt })
    .from(t.action)
    .where(eq(t.action.id, record.id));
  const editable = {
    text: record.text,
    description: record.description ?? null,
    dueDate: record.dueDate,
    ownerId: record.ownerId,
    completedAt: record.completedAt ?? null,
    touchpointId: none(record.touchpointId),
    organisationId: none(record.organisationId),
  };
  const updatedAt = record.updatedAt ?? record.createdAt;
  await tx
    .insert(t.action)
    .values({
      id: record.id,
      ...editable,
      createdBy: none(record.createdBy),
      createdAt: record.createdAt,
      updatedAt,
    })
    .onConflictDoUpdate({ target: t.action.id, set: { ...editable, updatedAt } });
  await replaceRows(
    tx,
    t.actionPerson,
    t.actionPerson.actionId,
    record.id,
    unique(record.personIds).map((personId) => ({ actionId: record.id, personId })),
  );
  const wasDone = Boolean(before?.completedAt);
  const isDone = Boolean(record.completedAt);
  if (before && wasDone !== isDone) {
    await addActionUpdate(tx, {
      actionId: record.id,
      kind: isDone ? 'completed' : 'reopened',
      createdBy: changedBy,
    });
  }
}

/**
 * Applies a write set: deletes the listed actions, saves touchpoints then actions, then deletes the
 * listed touchpoints (their join rows and actions go with them through the foreign keys).
 */
export async function commitWriteSet(tx: Tx, set: WriteSet, changedBy: string): Promise<void> {
  if (set.deleteActionIds.length > 0) {
    await tx.delete(t.action).where(inArray(t.action.id, set.deleteActionIds));
  }
  for (const record of set.touchpoints) await saveTouchpoint(tx, record);
  for (const record of set.actions) await saveAction(tx, record, changedBy);
  if (set.deleteTouchpointIds.length > 0) {
    await tx.delete(t.touchpoint).where(inArray(t.touchpoint.id, set.deleteTouchpointIds));
  }
}
