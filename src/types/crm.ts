import type { CustomFieldValues } from './config';

export type OrganisationRelationship = 'external' | 'internal';

export type ContactCadence =
  'weekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'half_yearly' | 'yearly';

export type PersonConnectionType = 'reports_to' | 'influences' | 'introduced_by' | 'works_with';

export type ResourceLink = { id: string; label: string; url: string };

/** A follow-up with its own identity: an owner, a due date, and links to the touchpoint, unit and people it concerns. */
export type ActionItem = {
  id: string;
  /** The action's title. */
  text: string;
  /** Optional detail, shown when the action is opened. */
  description?: string;
  dueDate: string;
  ownerId: string;
  completedAt?: string;
  touchpointId?: string;
  organisationId?: string;
  personIds: string[];
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  /** Derived in Postgres: true while the action is not completed. */
  open?: boolean;
  /** Set with every write: completed on or before its due date. */
  completedOnTime?: boolean;
  /** Derived in Postgres: scope ids inherited from the linked touchpoint. */
  scopeIds?: string[];
  /** Derived in Postgres: unit ids inherited from the linked touchpoint. */
  unitIds?: string[];
  /** Derived in Postgres: subject of the linked touchpoint. */
  touchpointSubject?: string;
};

export type ActionUpdateKind = 'note' | 'completed' | 'reopened';

/** One line of an action's history: a note someone added, or the action being completed or reopened. */
export type ActionUpdate = {
  id: string;
  actionId: string;
  kind: ActionUpdateKind;
  body?: string;
  createdBy?: string;
  createdAt: string;
};

export type PersonConnection = {
  personId: string;
  type: PersonConnectionType;
  note?: string;
};

export type Person = {
  id: string;
  fullName: string;
  organisationId: string;
  isMainContact: boolean;
  jobTitle?: string;
  email?: string;
  phone?: string;
  profileUrl?: string;
  sectorIds: string[];
  regionId?: string;
  ownerId?: string;
  supportingOwnerIds: string[];
  cadence?: ContactCadence;
  tagIds: string[];
  fields?: CustomFieldValues;
  connections: PersonConnection[];
  playbook: Record<string, string>;
  links: ResourceLink[];
  relationshipLevel?: number;
  importanceLevel?: number;
  lastTouchpointAt?: string;
  nextStepDueAt?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  /** Derived in Postgres: date of the first touchpoint with this person. */
  firstTouchpointAt?: string;
  /** Derived in Postgres: date of the first meeting with this person. */
  firstMeetingAt?: string;
};

/** The two required 0–5 ratings every person and organisation carries. */
export type LevelKind = 'relationship' | 'importance';

export type LevelSubject = 'person' | 'organisation';

export type StrategicValue = 'low' | 'medium' | 'high';
