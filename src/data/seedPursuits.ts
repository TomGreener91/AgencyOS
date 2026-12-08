import type { Project, ProjectStatus, StrategicValue } from '../types';
import type { SeedAction } from './seedActions';

/** A sample pursuit written in pipeline terms; converted to a project for the seed. */
export type SeedPursuit = {
  id: string;
  name: string;
  organisationId: string;
  stageId: 'os_target' | 'os_emerging' | 'os_pursued' | 'os_active' | 'os_won' | 'os_lost';
  strategicValue: StrategicValue;
  estimatedValue?: number;
  personIds: string[];
  /** The project's start date; defaults to the day it was created. */
  startDate?: string;
  leadStaffId?: string;
  tagIds: string[];
  actions?: SeedAction[];
  notes?: string;
  createdAt: string;
};

const STATUS_FOR_STAGE: Record<SeedPursuit['stageId'], ProjectStatus> = {
  os_target: 'Lead',
  os_emerging: 'Lead',
  os_active: 'Quoting',
  os_pursued: 'With Client',
  os_won: 'Active',
  os_lost: 'Closed',
};

/** The relationship fields a pursuit adds to a project. */
export const pursuitRelationship = (p: SeedPursuit): Partial<Project> => ({
  strategicValue: p.strategicValue,
  personIds: p.personIds,
  tagIds: p.tagIds,
  ...(p.leadStaffId ? { leadStaffId: p.leadStaffId } : {}),
});

/** Converts a sample pursuit into a project at the matching status. */
export const pursuitProject = (p: SeedPursuit): Project => ({
  id: p.id,
  organisationId: p.organisationId,
  name: p.name,
  description: p.notes ?? '',
  status: STATUS_FOR_STAGE[p.stageId],
  ...(p.stageId === 'os_lost'
    ? { closureType: 'Lost' as const, closureReason: 'Client chose another supplier.' }
    : {}),
  startDate: (p.startDate ?? p.createdAt).slice(0, 10),
  dueDate: '',
  defaultUpliftMultiplier: 1.6,
  createdAt: p.createdAt,
  ...(p.estimatedValue !== undefined ? { estimatedBudgetValue: p.estimatedValue } : {}),
  ...pursuitRelationship(p),
});
