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
  changedAt: string;
  changedBy: string;
};

export type StrategicValue = 'low' | 'medium' | 'high';
