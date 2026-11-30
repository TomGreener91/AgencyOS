import { describe, expect, it } from 'vitest';
import {
  clientUpdate,
  DELETE_FIELD,
  projectRelationshipUpdate,
  stakeholderProfileUpdate,
  withoutServerFields,
} from '@/services/crmWriteOps';
import { proj } from '@/test/crmFixtures';
import type { Client, Stakeholder } from '@/types';

const client: Client = {
  id: 'cl_1',
  name: 'Water',
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  parentId: undefined,
  importanceLevel: 4,
  phone: undefined,
};

const person = {
  id: 'p1',
  fullName: 'Morgan',
  clientId: 'uk',
  isMainContact: true,
  sectorIds: [],
  supportingOwnerIds: [],
  tagIds: ['t1'],
  connections: [],
  playbook: { a: 'b' },
  links: [],
  roleHistory: [],
  createdAt: 'c',
  createdBy: 'st',
  updatedAt: 'u',
  lastTouchpointAt: '2026-11-20',
  relationshipLevel: 3,
  importanceLevel: 5,
  jobTitle: undefined,
} satisfies Stakeholder;

describe('clientUpdate', () => {
  it('clears optional fields that were emptied, including moving to the top level', () => {
    const payload = clientUpdate(client);
    expect(payload.parentId).toBe(DELETE_FIELD);
    expect(payload.phone).toBe(DELETE_FIELD);
    expect(payload.importanceLevel).toBe(4);
    expect(payload.relationshipLevel).toBe(DELETE_FIELD);
  });
  it('never touches audit creation fields', () =>
    expect(clientUpdate({ ...client, createdAt: 'x' })).not.toHaveProperty('createdAt'));
});

describe('withoutServerFields', () => {
  it('drops trigger-owned fields and the sync stamp, keeping the rest', () =>
    expect(
      withoutServerFields('projects', {
        id: 'p',
        name: 'X',
        influenced: true,
        approvedRevenue: 5,
        syncAt: 1,
      }),
    ).toEqual({ id: 'p', name: 'X' }));
});

describe('stakeholderProfileUpdate', () => {
  it('writes edited fields and levels, clears emptied ones, and leaves activity alone', () => {
    const payload = stakeholderProfileUpdate(person);
    expect(payload.fullName).toBe('Morgan');
    expect(payload.jobTitle).toBe(DELETE_FIELD);
    expect(payload.playbook).toEqual({ a: 'b' });
    expect([payload.relationshipLevel, payload.importanceLevel]).toEqual([3, 5]);
    for (const key of ['lastTouchpointAt', 'nextStepDueAt', 'createdAt', 'createdBy']) {
      expect(payload).not.toHaveProperty(key);
    }
  });
  it('can limit the write to specific fields', () =>
    expect(stakeholderProfileUpdate(person, ['playbook', 'updatedAt'])).toEqual({
      playbook: { a: 'b' },
      updatedAt: 'u',
    }));
});

describe('projectRelationshipUpdate', () => {
  it('writes only relationship fields, clearing emptied ones, never project delivery fields', () =>
    expect(
      projectRelationshipUpdate(
        proj({ stakeholderIds: ['p1'], strategicValue: 'high', status: 'Active', name: 'X' }),
      ),
    ).toEqual({
      stakeholderIds: ['p1'],
      involvedAt: DELETE_FIELD,
      strategicValue: 'high',
      leadStaffId: DELETE_FIELD,
      tagIds: DELETE_FIELD,
      fields: DELETE_FIELD,
    }));
});
