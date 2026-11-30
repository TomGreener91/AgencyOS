import type { Client, Project, Stakeholder } from '@/types';
import { SYNC_FIELD, TRIGGER_OWNED_FIELDS, type CrmCollection } from '@/utils/crmDerived';

/** Marks a field to be removed from the stored document; the data provider maps it to its own delete sentinel. */
export const DELETE_FIELD: unique symbol = Symbol('deleteField');

export type UpdatePayload<T> = { [K in keyof T]?: T[K] | typeof DELETE_FIELD };

const CLIENT_FIELDS = [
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
] as const satisfies readonly (keyof Client)[];

const STAKEHOLDER_PROFILE_FIELDS = [
  'fullName',
  'clientId',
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
  'roleHistory',
  'archived',
  'updatedAt',
] as const satisfies readonly (keyof Stakeholder)[];

const PROJECT_RELATIONSHIP_FIELDS = [
  'stakeholderIds',
  'involvedAt',
  'strategicValue',
  'leadStaffId',
  'tagIds',
  'fields',
] as const satisfies readonly (keyof Project)[];

type StakeholderProfileField = (typeof STAKEHOLDER_PROFILE_FIELDS)[number];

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
export const clientUpdate = (client: Client): UpdatePayload<Client> =>
  pickForUpdate(client, CLIENT_FIELDS);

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
export const stakeholderProfileUpdate = (
  stakeholder: Stakeholder,
  fields?: readonly (keyof Stakeholder)[],
): UpdatePayload<Stakeholder> => {
  const keys = fields
    ? STAKEHOLDER_PROFILE_FIELDS.filter((key) => fields.includes(key))
    : STAKEHOLDER_PROFILE_FIELDS;
  return pickForUpdate<Stakeholder, StakeholderProfileField>(stakeholder, keys);
};

/**
 * Builds a project's relationship fields, so CRM edits never overwrite its budget, status or delivery details.
 */
export const projectRelationshipUpdate = (project: Project): UpdatePayload<Project> =>
  pickForUpdate(project, PROJECT_RELATIONSHIP_FIELDS);
