import type { Organisation, Project, Person } from '@/types';
import { SYNC_FIELD, TRIGGER_OWNED_FIELDS, type CrmCollection } from '@/utils/crmDerived';

/** Marks a field to be removed from the stored document; the data provider maps it to its own delete sentinel. */
export const DELETE_FIELD: unique symbol = Symbol('deleteField');

export type UpdatePayload<T> = { [K in keyof T]?: T[K] | typeof DELETE_FIELD };

const ORGANISATION_FIELDS = [
  'name',
  'sectorId',
  'contactEmail',
  'phone',
  'website',
  'headquarters',
  'status',
  'ownerIds',
  'parentId',
  'relationship',
  'relationshipLevel',
  'importanceLevel',
  'regionId',
  'tagIds',
  'fields',
  'links',
  'archived',
  'updatedAt',
] as const satisfies readonly (keyof Organisation)[];

const PERSON_PROFILE_FIELDS = [
  'fullName',
  'organisationId',
  'isMainContact',
  'jobTitle',
  'email',
  'phone',
  'profileUrl',
  'sectorIds',
  'regionId',
  'ownerId',
  'supportingOwnerIds',
  'cadence',
  'relationshipLevel',
  'importanceLevel',
  'tagIds',
  'fields',
  'connections',
  'playbook',
  'links',
  'archived',
  'updatedAt',
] as const satisfies readonly (keyof Person)[];

const PROJECT_RELATIONSHIP_FIELDS = [
  'personIds',
  'involvedAt',
  'strategicValue',
  'leadStaffId',
  'tagIds',
  'fields',
] as const satisfies readonly (keyof Project)[];

type PersonProfileField = (typeof PERSON_PROFILE_FIELDS)[number];

const pickForUpdate = <T extends object, K extends keyof T>(
  record: T,
  keys: readonly K[],
): UpdatePayload<T> => {
  const payload: UpdatePayload<T> = {};
  for (const key of keys) payload[key] = record[key] ?? DELETE_FIELD;
  return payload;
};

/**
 * Builds the editable fields of an organisation unit, clearing emptied ones so moves to the top level persist.
 */
export const organisationUpdate = (organisation: Organisation): UpdatePayload<Organisation> =>
  pickForUpdate(organisation, ORGANISATION_FIELDS);

/**
 * Drops the fields triggers own (and the sync stamp) from a record, so a full-document write never overwrites them.
 */
export const withoutServerFields = <T extends object>(collection: CrmCollection, record: T): T => {
  const dropped = new Set<string>([...TRIGGER_OWNED_FIELDS[collection], SYNC_FIELD]);
  return Object.fromEntries(Object.entries(record).filter(([key]) => !dropped.has(key))) as T;
};

/**
 * Builds a person's profile fields and levels (optionally only the given ones), leaving touchpoint activity untouched.
 */
export const personProfileUpdate = (
  person: Person,
  fields?: readonly (keyof Person)[],
): UpdatePayload<Person> => {
  const keys = fields
    ? PERSON_PROFILE_FIELDS.filter((key) => fields.includes(key))
    : PERSON_PROFILE_FIELDS;
  return pickForUpdate<Person, PersonProfileField>(person, keys);
};

/**
 * Builds a project's relationship fields, so CRM edits never overwrite its budget, status or delivery details.
 */
export const projectRelationshipUpdate = (project: Project): UpdatePayload<Project> =>
  pickForUpdate(project, PROJECT_RELATIONSHIP_FIELDS);
