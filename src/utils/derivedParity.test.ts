import { describe, expect, it } from 'vitest';
import { approvedQuote, proj } from '@/test/crmFixtures';
import type { ActionItem, Client, Engagement, Stakeholder } from '@/types';
import { checkDerivedParity } from '@/utils/derivedParity';
import { buildOrgIndex } from '@/utils/orgTree';

const clients: Client[] = [
  {
    id: 'grp',
    name: 'grp',
    sectorId: '',
    contactEmail: '',
    status: 'Active',
    ownerIds: [],
    tagIds: [],
  },
  {
    id: 'uk',
    name: 'uk',
    parentId: 'grp',
    sectorId: '',
    contactEmail: '',
    status: 'Active',
    ownerIds: [],
    tagIds: [],
    lastTouchpointAt: '2026-11-05',
  },
];

const stakeholders = (lastTouchpointAt = '2026-11-05'): Stakeholder[] => [
  {
    id: 'p1',
    fullName: 'p1',
    clientId: 'uk',
    lastTouchpointAt,
    nextStepDueAt: '2026-12-01',
    firstTouchpointAt: '2026-11-05',
    firstMeetingAt: '2026-11-05',
  } as Stakeholder,
];

const engagements: Engagement[] = [
  {
    id: 't1',
    clientId: 'uk',
    date: '2026-11-05',
    typeId: 'meeting',
    subject: 'Kick-off',
    notes: '',
    internalAttendeeIds: [],
    externalAttendeeNames: [],
    stakeholderIds: ['p1'],
    unitIds: ['uk'],
    scopeIds: ['grp', 'uk'],
    hasOpenActions: true,
  },
];

const actions: ActionItem[] = [
  {
    id: 'a1',
    text: 'Follow up',
    dueDate: '2026-12-01',
    ownerId: 'st_1',
    touchpointId: 't1',
    clientId: 'uk',
    stakeholderIds: ['p1'],
    createdAt: '',
    createdBy: '',
    open: true,
    unitIds: ['uk'],
    scopeIds: ['grp', 'uk'],
    touchpointSubject: 'Kick-off',
  },
];

const projects = [
  proj({ id: 'pr1', involvedAt: '2026-11-10', stakeholderIds: ['p1'], influenced: true }),
];

const build = (people = stakeholders(), quotes?: ReturnType<typeof approvedQuote>[]) => ({
  data: {
    clients,
    stakeholders: people,
    projects: projects.map((p) => ({ ...p, approvedRevenue: 15000 })),
    engagements,
    actions,
    ...(quotes ? { quotes } : {}),
  },
  ctx: { index: buildOrgIndex(clients), isMeetingType: (id?: string) => id === 'meeting' },
});

describe('checkDerivedParity', () => {
  it('reports nothing when every stored field matches', () => {
    const { data, ctx } = build(undefined, [approvedQuote('pr1', 15000)]);
    expect(checkDerivedParity(data, ctx)).toEqual([]);
  });

  it('reports one mismatch for a wrong person lastTouchpointAt', () => {
    const { data, ctx } = build(stakeholders('2026-01-01'));
    expect(checkDerivedParity(data, ctx)).toEqual([
      {
        collection: 'stakeholders',
        id: 'p1',
        field: 'lastTouchpointAt',
        stored: '2026-01-01',
        expected: '2026-11-05',
      },
    ]);
  });

  it('ignores a wrong approvedRevenue when quotes are omitted', () => {
    const { data, ctx } = build();
    data.projects = data.projects.map((p) => ({ ...p, approvedRevenue: 1 }));
    expect(checkDerivedParity(data, ctx)).toEqual([]);
  });

  it('flags a wrong approvedRevenue when quotes are given', () => {
    const { data, ctx } = build(undefined, [approvedQuote('pr1', 99)]);
    expect(checkDerivedParity(data, ctx)).toEqual([
      { collection: 'projects', id: 'pr1', field: 'approvedRevenue', stored: 15000, expected: 99 },
    ]);
  });

  it('flags a missing stored boolean', () => {
    const { data, ctx } = build();
    data.engagements = [{ ...engagements[0], hasOpenActions: undefined }];
    expect(checkDerivedParity(data, ctx).map((m) => m.field)).toEqual(['hasOpenActions']);
  });
});
