import type { Client, Project, Stakeholder } from '@/types';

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
  'marketId',
  'regionId',
  'tagIds',
  'links',
  'archived',
  'updatedAt',
] as const satisfies readonly (keyof Client)[];

const STAKEHOLDER_ACTIVITY_FIELDS = [
  'lastTouchpointAt',
  'nextStepDueAt',
  'relationshipLevel',
] as const satisfies readonly (keyof Stakeholder)[];

const STAKEHOLDER_PROFILE_FIELDS = [
  'fullName',
  'clientId',
  'isMainContact',
  'jobTitle',
  'email',
  'phone',
  'profileUrl',
  'sectorIds',
  'marketId',
  'regionId',
  'leadershipLevelId',
  'archetypeId',
  'ownerId',
  'supportingOwnerIds',
  'cadence',
  'relationshipLevel',
  'importanceLevel',
  'tagIds',
  'connections',
  'playbook',
  'links',
  'roleHistory',
  'archived',
  'updatedAt',
] as const satisfies readonly (keyof Stakeholder)[];

const PROJECT_RELATIONSHIP_FIELDS = [
  'leadTypeId',
  'stakeholderIds',
  'involvedAt',
  'strategicValue',
  'leadStaffId',
  'externalRef',
  'tagIds',
  'nextStep',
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
 * Builds the touchpoint-derived fields of a person (activity and relationship level), so touchpoint saves never overwrite their profile.
 */
export const stakeholderActivityUpdate = (stakeholder: Stakeholder): UpdatePayload<Stakeholder> =>
  pickForUpdate(stakeholder, STAKEHOLDER_ACTIVITY_FIELDS);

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
