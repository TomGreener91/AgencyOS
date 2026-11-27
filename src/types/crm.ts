export type OrganisationRelationship = 'external' | 'internal';

export type ContactCadence =
  'weekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'half_yearly' | 'yearly';

export type StakeholderConnectionType =
  'reports_to' | 'influences' | 'introduced_by' | 'works_with';

export type ResourceLink = { id: string; label: string; url: string };

export type NextStep = { text: string; dueDate: string; ownerId: string; completedAt?: string };

export type RoleHistoryEntry = { clientId: string; jobTitle?: string; until: string };

export type StakeholderConnection = {
  stakeholderId: string;
  type: StakeholderConnectionType;
  note?: string;
};

export type ScoreSnapshot = {
  id: string;
  values: Record<string, number>;
  factorValues: Record<string, number>;
  totals: Record<string, number>;
  tierIds: Record<string, string>;
  scoredAt: string;
  scoredBy: string;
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
  marketId?: string;
  regionId?: string;
  leadershipLevelId?: string;
  archetypeId?: string;
  ownerId?: string;
  supportingOwnerIds: string[];
  journeyStageId?: string;
  cadence?: ContactCadence;
  tagIds: string[];
  connections: StakeholderConnection[];
  playbook: Record<string, string>;
  links: ResourceLink[];
  roleHistory: RoleHistoryEntry[];
  latestScore?: ScoreSnapshot;
  lastTouchpointAt?: string;
  nextStepDueAt?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
};

export type StageHistoryEntry = {
  id: string;
  stakeholderId: string;
  fromStageId?: string;
  toStageId: string;
  changedAt: string;
  changedBy: string;
  touchpointId?: string;
};

export type StageChange = { stakeholderId: string; fromStageId?: string; toStageId: string };

export type OpportunityStrategicValue = 'low' | 'medium' | 'high';

export type Opportunity = {
  id: string;
  name: string;
  description?: string;
  clientId?: string;
  sectorId?: string;
  marketId?: string;
  regionId?: string;
  leadStaffId?: string;
  stageId: string;
  strategicValue: OpportunityStrategicValue;
  valueScore?: number;
  estimatedValue?: number;
  stakeholderIds: string[];
  involvedAt?: string;
  externalRef?: string;
  projectIds: string[];
  tagIds: string[];
  nextStep?: NextStep;
  notes?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
};
