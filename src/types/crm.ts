import type { CustomFieldValues } from './config';

export type OrganisationRelationship = 'external' | 'internal';

export type ContactCadence =
  'weekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'half_yearly' | 'yearly';

export type StakeholderConnectionType =
  'reports_to' | 'influences' | 'introduced_by' | 'works_with';

export type ResourceLink = { id: string; label: string; url: string };

/** A follow-up with its own identity: an owner, a due date, and links to the touchpoint, unit and people it concerns. */
export type ActionItem = {
  id: string;
  text: string;
  dueDate: string;
  ownerId: string;
  completedAt?: string;
  touchpointId?: string;
  clientId?: string;
  stakeholderIds: string[];
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  /** Derived by Cloud Functions: true while the action is not completed. */
  open?: boolean;
  /** Set with every write: completed on or before its due date. */
  completedOnTime?: boolean;
  /** Derived by Cloud Functions: scope ids inherited from the linked touchpoint. */
  scopeIds?: string[];
  /** Derived by Cloud Functions: unit ids inherited from the linked touchpoint. */
  unitIds?: string[];
  /** Derived by Cloud Functions: subject of the linked touchpoint. */
  touchpointSubject?: string;
};

export type RoleHistoryEntry = { clientId: string; jobTitle?: string; until: string };

export type StakeholderConnection = {
  stakeholderId: string;
  type: StakeholderConnectionType;
  note?: string;
};

export type Stakeholder = {
  id: string;
  fullName: string;
  clientId: string;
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
  connections: StakeholderConnection[];
  playbook: Record<string, string>;
  links: ResourceLink[];
  roleHistory: RoleHistoryEntry[];
  relationshipLevel?: number;
  importanceLevel?: number;
  lastTouchpointAt?: string;
  nextStepDueAt?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  /** Derived by Cloud Functions: date of the first touchpoint with this person. */
  firstTouchpointAt?: string;
  /** Derived by Cloud Functions: date of the first meeting with this person. */
  firstMeetingAt?: string;
  /** Derived-sync stamp in milliseconds; stored as a Firestore Timestamp. */
  syncAt?: number;
};

/** The two required 0–5 ratings every person and organisation carries. */
export type LevelKind = 'relationship' | 'importance';

export type LevelSubject = 'stakeholder' | 'organisation';

/** A recorded change to a person's or organisation's relationship or importance level. */
export type LevelHistoryEntry = {
  id: string;
  subjectType: LevelSubject;
  subjectId: string;
  level: LevelKind;
  from?: number;
  to: number;
  /** Set with the entry: `set` for a first rating. */
  direction?: LevelDirection;
  changedAt: string;
  changedBy: string;
};

/** Which way a level history entry moved the level. */
export type LevelDirection = 'up' | 'down' | 'set';

export type StrategicValue = 'low' | 'medium' | 'high';
