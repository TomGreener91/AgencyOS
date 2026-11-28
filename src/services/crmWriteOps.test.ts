import { describe, expect, it } from 'vitest';
import {
  clientUpdate,
  DELETE_FIELD,
  projectRelationshipUpdate,
  scoreWrites,
  stakeholderActivityUpdate,
  stakeholderProfileUpdate,
} from '@/services/crmWriteOps';
import { proj } from '@/test/crmFixtures';
import type { Client, ScoreSnapshot, Stakeholder } from '@/types';

const client: Client = {
  id: 'cl_1',
  name: 'Water',
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  parentId: undefined,
  unitTypeId: 'ut_dept',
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
  journeyStageId: 'met',
  latestScore: { id: 's' } as ScoreSnapshot,
  jobTitle: undefined,
} satisfies Stakeholder;

describe('clientUpdate', () => {
  it('clears optional fields that were emptied, including moving to the top level', () => {
    const payload = clientUpdate(client);
    expect(payload.parentId).toBe(DELETE_FIELD);
    expect(payload.phone).toBe(DELETE_FIELD);
    expect(payload.unitTypeId).toBe('ut_dept');
  });
  it('never touches scores or audit creation fields', () => {
    const payload = clientUpdate({
      ...client,
      latestScore: { id: 's' } as ScoreSnapshot,
      createdAt: 'x',
    });
    expect(payload).not.toHaveProperty('latestScore');
    expect(payload).not.toHaveProperty('createdAt');
  });
});

describe('stakeholderActivityUpdate', () => {
  it('writes only derived activity fields and clears missing ones', () =>
    expect(stakeholderActivityUpdate(person)).toEqual({
      lastTouchpointAt: '2026-11-20',
      nextStepDueAt: DELETE_FIELD,
      journeyStageId: 'met',
    }));
});

describe('stakeholderProfileUpdate', () => {
  it('writes edited fields, clears emptied ones, and leaves scores, activity and stage alone', () => {
    const payload = stakeholderProfileUpdate(person);
    expect(payload.fullName).toBe('Morgan');
    expect(payload.jobTitle).toBe(DELETE_FIELD);
    expect(payload.playbook).toEqual({ a: 'b' });
    for (const key of [
      'latestScore',
      'lastTouchpointAt',
      'nextStepDueAt',
      'journeyStageId',
      'createdAt',
      'createdBy',
    ]) {
      expect(payload).not.toHaveProperty(key);
    }
  });
  it('can limit the write to specific fields', () =>
    expect(stakeholderProfileUpdate(person, ['playbook', 'updatedAt'])).toEqual({
      playbook: { a: 'b' },
      updatedAt: 'u',
    }));
});

describe('scoreWrites', () => {
  it('replaces latestScore wholesale instead of deep-merging it', () => {
    const snapshot = {
      id: 'scr',
      values: { rel: 3 },
      factorValues: {},
      totals: {},
      tierIds: {},
      scoredAt: 'x',
      scoredBy: 'st',
    };
    const writes = scoreWrites('stakeholder', 'p1', snapshot);
    expect(writes).toEqual([
      { path: ['stakeholders', 'p1', 'scores', 'scr'], data: snapshot },
      {
        path: ['stakeholders', 'p1'],
        data: { latestScore: snapshot },
        mergeFields: ['latestScore'],
      },
    ]);
  });
  it('targets clients for organisation scores', () =>
    expect(scoreWrites('organisation', 'cl_1', { id: 's' } as ScoreSnapshot)[1].path).toEqual([
      'clients',
      'cl_1',
    ]));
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
      valueScore: DELETE_FIELD,
      leadStaffId: DELETE_FIELD,
      externalRef: DELETE_FIELD,
      tagIds: DELETE_FIELD,
      nextStep: DELETE_FIELD,
    }));
});
