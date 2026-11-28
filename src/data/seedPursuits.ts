import type { NextStep, Project, ProjectStatus, StrategicValue } from '../types';

/** A sample pursuit written in pipeline terms; converted to a project for the seed. */
export type SeedPursuit = {
  id: string;
  name: string;
  clientId: string;
  stageId: 'os_target' | 'os_emerging' | 'os_pursued' | 'os_active' | 'os_won' | 'os_lost';
  strategicValue: StrategicValue;
  valueScore?: number;
  estimatedValue?: number;
  stakeholderIds: string[];
  involvedAt?: string;
  leadStaffId?: string;
  externalRef?: string;
  tagIds: string[];
  nextStep?: NextStep;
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
  stakeholderIds: p.stakeholderIds,
  tagIds: p.tagIds,
  ...(p.valueScore !== undefined ? { valueScore: p.valueScore } : {}),
  ...(p.involvedAt ? { involvedAt: p.involvedAt } : {}),
  ...(p.leadStaffId ? { leadStaffId: p.leadStaffId } : {}),
  ...(p.externalRef ? { externalRef: p.externalRef } : {}),
  ...(p.nextStep ? { nextStep: p.nextStep } : {}),
});

/** Converts a sample pursuit into a project at the matching status. */
export const pursuitProject = (p: SeedPursuit): Project => ({
  id: p.id,
  clientId: p.clientId,
  name: p.name,
  description: p.notes ?? '',
  status: STATUS_FOR_STAGE[p.stageId],
  ...(p.stageId === 'os_lost'
    ? { closureType: 'Lost' as const, closureReason: 'Client chose another supplier.' }
    : {}),
  startDate: (p.involvedAt ?? p.createdAt).slice(0, 10),
  dueDate: '',
  defaultUpliftMultiplier: 1.6,
  createdAt: p.createdAt,
  ...(p.estimatedValue !== undefined ? { estimatedBudgetValue: p.estimatedValue } : {}),
  ...pursuitRelationship(p),
});
