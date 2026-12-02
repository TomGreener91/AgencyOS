// Writes organisations, people and project relationships. Each save is an upsert that replaces a
// record's join sets and answers, so what is stored always matches the record the app sent.
import { eq, type Column } from 'drizzle-orm';
import type { CustomFieldValues, Organisation, Person, Project } from '@/types';
import type { Db } from '../client';
import * as t from '../schema';
import { none } from '../values';

/** A Drizzle transaction, which reads and writes like the database itself. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Any join table, which a record's rows are replaced in. */
export type JoinTable = Parameters<Tx['delete']>[0];

/** The tables that hold one custom field answer per row. */
export type AnswerTable =
  | typeof t.organisationFieldAnswer
  | typeof t.personFieldAnswer
  | typeof t.projectFieldAnswer
  | typeof t.touchpointFieldAnswer;

/** Drops repeated ids, keeping first-seen order. */
export const unique = (ids: readonly string[]): string[] => [...new Set(ids)];

/** Replaces one record's rows in a join table with exactly `rows`. */
export async function replaceRows(
  tx: Tx,
  table: JoinTable,
  ownerColumn: Column,
  owner: string,
  rows: object[],
): Promise<void> {
  await tx.delete(table).where(eq(ownerColumn, owner));
  if (rows.length > 0) await tx.insert(table).values(rows);
}

/** Replaces a record's custom field answers; the option decides which field an answer belongs to. */
export async function replaceAnswers(
  tx: Tx,
  table: AnswerTable,
  recordId: string,
  fields: CustomFieldValues | undefined,
): Promise<void> {
  const optionIds = unique(Object.values(fields ?? {}).flat());
  await replaceRows(
    tx,
    table,
    table.recordId,
    recordId,
    optionIds.map((optionId) => ({ recordId, optionId })),
  );
}

/** Creates or replaces an organisation with its owners, tags and field answers. */
export async function saveOrganisation(tx: Tx, record: Organisation): Promise<void> {
  const editable = {
    name: record.name,
    parentId: none(record.parentId),
    relationship: record.relationship ?? 'external',
    status: none(record.status),
    sectorId: none(record.sectorId),
    regionId: none(record.regionId),
    contactEmail: none(record.contactEmail),
    phone: none(record.phone),
    website: none(record.website),
    headquarters: none(record.headquarters),
    relationshipLevel: record.relationshipLevel ?? null,
    importanceLevel: record.importanceLevel ?? null,
    links: record.links ?? [],
    archived: record.archived ?? false,
  };
  const now = new Date().toISOString();
  const updatedAt = record.updatedAt ?? now;
  await tx
    .insert(t.organisation)
    .values({ id: record.id, ...editable, createdAt: record.createdAt ?? now, updatedAt })
    .onConflictDoUpdate({ target: t.organisation.id, set: { ...editable, updatedAt } });
  await replaceRows(
    tx,
    t.organisationOwner,
    t.organisationOwner.organisationId,
    record.id,
    unique(record.ownerIds).map((staffId) => ({ organisationId: record.id, staffId })),
  );
  await replaceRows(
    tx,
    t.organisationTag,
    t.organisationTag.organisationId,
    record.id,
    unique(record.tagIds).map((tagId) => ({ organisationId: record.id, tagId })),
  );
  await replaceAnswers(tx, t.organisationFieldAnswer, record.id, record.fields);
}

/** The person fields that live in the person table, as the columns they write. */
const personColumns = (record: Person, updatedAt: string) => ({
  fullName: record.fullName,
  organisationId: record.organisationId,
  isMainContact: record.isMainContact,
  jobTitle: none(record.jobTitle),
  email: none(record.email),
  phone: none(record.phone),
  profileUrl: none(record.profileUrl),
  regionId: none(record.regionId),
  ownerId: none(record.ownerId),
  cadence: none(record.cadence),
  relationshipLevel: record.relationshipLevel ?? null,
  importanceLevel: record.importanceLevel ?? null,
  playbook: record.playbook,
  links: record.links,
  archived: record.archived ?? false,
  updatedAt,
});

/** The person fields a partial save may name; derived and audit fields are not among them. */
export const PERSON_FIELDS: readonly string[] = [
  'fullName',
  'organisationId',
  'isMainContact',
  'jobTitle',
  'email',
  'phone',
  'profileUrl',
  'regionId',
  'ownerId',
  'cadence',
  'relationshipLevel',
  'importanceLevel',
  'playbook',
  'links',
  'archived',
  'sectorIds',
  'supportingOwnerIds',
  'tagIds',
  'connections',
  'fields',
];

/**
 * Creates a person, or updates one: all writable fields, or only those named in `fields`.
 * A person that does not exist yet is always written in full.
 */
export async function savePerson(
  tx: Tx,
  record: Person,
  fields?: readonly (keyof Person)[],
): Promise<void> {
  const [stored] = await tx
    .select({ id: t.person.id })
    .from(t.person)
    .where(eq(t.person.id, record.id));
  const now = new Date().toISOString();
  const columns = personColumns(record, record.updatedAt ?? now);
  if (!stored) {
    await tx.insert(t.person).values({
      id: record.id,
      ...columns,
      createdBy: none(record.createdBy),
      createdAt: record.createdAt ?? now,
    });
  }
  const only = stored && fields ? new Set<string>(fields) : undefined;
  const writes = (name: string): boolean => only === undefined || only.has(name);

  if (stored) {
    // A save always moves the stamp, even when only some fields are named.
    const set = Object.fromEntries(
      Object.entries(columns).filter(([name]) => name === 'updatedAt' || writes(name)),
    );
    await tx.update(t.person).set(set).where(eq(t.person.id, record.id));
  }
  if (writes('sectorIds')) {
    await replaceRows(
      tx,
      t.personSector,
      t.personSector.personId,
      record.id,
      unique(record.sectorIds).map((sectorId) => ({ personId: record.id, sectorId })),
    );
  }
  if (writes('supportingOwnerIds')) {
    await replaceRows(
      tx,
      t.personSupportingOwner,
      t.personSupportingOwner.personId,
      record.id,
      unique(record.supportingOwnerIds).map((staffId) => ({ personId: record.id, staffId })),
    );
  }
  if (writes('tagIds')) {
    await replaceRows(
      tx,
      t.personTag,
      t.personTag.personId,
      record.id,
      unique(record.tagIds).map((tagId) => ({ personId: record.id, tagId })),
    );
  }
  if (writes('connections')) {
    const byKey = new Map(record.connections.map((c) => [`${c.personId}|${c.type}`, c]));
    await replaceRows(
      tx,
      t.personConnection,
      t.personConnection.personId,
      record.id,
      [...byKey.values()].map((c) => ({
        personId: record.id,
        otherId: c.personId,
        type: c.type,
        note: none(c.note),
      })),
    );
  }
  if (writes('fields')) await replaceAnswers(tx, t.personFieldAnswer, record.id, record.fields);
}

/** The relationship fields of a project, the only ones a CRM save may change. */
export type ProjectRelationship = Pick<
  Project,
  'id' | 'personIds' | 'involvedAt' | 'strategicValue' | 'leadStaffId' | 'tagIds' | 'fields'
>;

/** Updates a project's people, pursuit details, tags and answers, leaving budget, status and dates alone; false when the project does not exist. */
export async function saveProjectRelationship(
  tx: Tx,
  record: ProjectRelationship,
): Promise<boolean> {
  const updated = await tx
    .update(t.project)
    .set({
      involvedAt: none(record.involvedAt),
      strategicValue: none(record.strategicValue),
      leadStaffId: none(record.leadStaffId),
    })
    .where(eq(t.project.id, record.id))
    .returning({ id: t.project.id });
  if (updated.length === 0) return false;
  await replaceRows(
    tx,
    t.projectPerson,
    t.projectPerson.projectId,
    record.id,
    unique(record.personIds ?? []).map((personId) => ({ projectId: record.id, personId })),
  );
  await replaceRows(
    tx,
    t.projectTag,
    t.projectTag.projectId,
    record.id,
    unique(record.tagIds ?? []).map((tagId) => ({ projectId: record.id, tagId })),
  );
  await replaceAnswers(tx, t.projectFieldAnswer, record.id, record.fields);
  return true;
}
