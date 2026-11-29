import { describe, expect, it } from 'vitest';
import type { Client, Engagement, Stakeholder } from '@/types';
import { buildOrgIndex } from '@/utils/orgTree';
import type { TagAlert } from '@/utils/tags';
import {
  defaultUnitFor,
  draftFromEngagement,
  draftToEngagement,
  emptyDraft,
  validateTouchpointDraft,
  type TouchpointDraft,
} from '@/utils/touchpointForm';

const unit = (id: string, parentId?: string): Client => ({
  id,
  name: id,
  parentId,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
});

const index = buildOrgIndex([
  unit('grp'),
  unit('uk', 'grp'),
  unit('water', 'uk'),
  unit('flood', 'water'),
  unit('fin1', 'uk'),
  unit('riv'),
]);

const people = new Map<string, Stakeholder>(
  [
    { id: 'p1', clientId: 'flood', relationshipLevel: 1 },
    { id: 'p2', clientId: 'fin1' },
    { id: 'p3', clientId: 'riv' },
  ].map((p) => [p.id, p as Stakeholder]),
);

const valid = (overrides: Partial<TouchpointDraft> = {}): TouchpointDraft => ({
  ...emptyDraft({}, '2026-11-27', 'st_1', 'tpt_meeting'),
  subject: 'Catch-up',
  notes: 'Talked about the bid.',
  stakeholderIds: ['p1'],
  clientId: 'flood',
  ...overrides,
});

const meta = {
  id: 'eng_new',
  createdBy: 'st_1',
  now: '2026-11-27T12:00:00.000Z',
};

const danger: TagAlert = { tagId: 'nogo', tagName: 'No-go', level: 'danger', message: 'No-go' };

describe('defaultUnitFor', () => {
  it('defaults the unit to the common ancestor', () =>
    expect(defaultUnitFor(['p1', 'p2'], people, index)).toBe('uk'));
  it('uses the person’s own unit for one person', () =>
    expect(defaultUnitFor(['p1'], people, index)).toBe('flood'));
  it('returns undefined across separate trees', () =>
    expect(defaultUnitFor(['p1', 'p3'], people, index)).toBeUndefined());
});

describe('emptyDraft', () => {
  it('prefills people, unit and our attendee', () => {
    const d = emptyDraft({ stakeholderIds: ['p1'], clientId: 'flood' }, '2026-11-27', 'st_1');
    expect(d).toMatchObject({
      date: '2026-11-27',
      stakeholderIds: ['p1'],
      clientId: 'flood',
      clientIdTouched: true,
      internalAttendeeIds: ['st_1'],
      actions: [],
    });
  });
});

describe('validateTouchpointDraft', () => {
  it('requires people and core fields', () =>
    expect(
      validateTouchpointDraft({ ...emptyDraft({}, '2026-11-27', 'st_1'), typeId: '' }, []),
    ).toEqual([
      'Choose a touchpoint type.',
      'Subject is required.',
      'Add at least one person.',
      'Notes are required.',
    ]));
  it('requires a date', () =>
    expect(validateTouchpointDraft(valid({ date: '' }), [])).toContain('Date is required.'));
  it('accepts named attendees instead of records', () =>
    expect(
      validateTouchpointDraft(
        valid({ stakeholderIds: [], externalAttendeeNames: ['A. Guest'] }),
        [],
      ),
    ).toEqual([]));
  it('requires a due date and an owner for every action', () =>
    expect(
      validateTouchpointDraft(
        valid({
          actions: [
            { text: 'Send deck', dueDate: '2026-12-01', ownerId: 'st_1' },
            { text: 'Book workshop', dueDate: '', ownerId: 'st_1' },
          ],
        }),
        [],
      ),
    ).toContain('Each action needs a due date and an owner.'));
  it('ignores blank action rows', () =>
    expect(
      validateTouchpointDraft(valid({ actions: [{ text: ' ', dueDate: '', ownerId: '' }] }), []),
    ).toEqual([]));
  it('requires acknowledgement for danger alerts', () => {
    expect(validateTouchpointDraft(valid(), [danger])).toContain(
      'Confirm you have approval to engage despite the alert.',
    );
    expect(validateTouchpointDraft(valid({ alertAcknowledged: true }), [danger])).toEqual([]);
  });
});

describe('draftFromEngagement', () => {
  it('loads the touchpoint’s own actions, soonest first', () =>
    expect(
      draftFromEngagement(
        {
          ...valid(),
          id: 'tp',
          date: '2026-11-20',
          externalAttendeeNames: [],
          internalAttendeeIds: [],
          clientId: 'flood',
        },
        [
          {
            id: 'a2',
            text: 'Later',
            dueDate: '2026-12-09',
            ownerId: 'st_1',
            touchpointId: 'tp',
            stakeholderIds: [],
            createdAt: '',
            createdBy: '',
          },
          {
            id: 'a1',
            text: 'Sooner',
            dueDate: '2026-12-01',
            ownerId: 'st_2',
            touchpointId: 'tp',
            stakeholderIds: [],
            createdAt: '',
            createdBy: '',
            completedAt: 'x',
          },
          {
            id: 'a9',
            text: 'Other',
            dueDate: '2026-11-01',
            ownerId: 'st_1',
            touchpointId: 'other',
            stakeholderIds: [],
            createdAt: '',
            createdBy: '',
          },
        ],
      ).actions,
    ).toEqual([
      { id: 'a1', text: 'Sooner', dueDate: '2026-12-01', ownerId: 'st_2', completedAt: 'x' },
      { id: 'a2', text: 'Later', dueDate: '2026-12-09', ownerId: 'st_1' },
    ]));
});

describe('draftToEngagement', () => {
  it('stamps creation fields on a new touchpoint', () =>
    expect(draftToEngagement(valid(), meta)).toMatchObject({
      id: 'eng_new',
      createdAt: meta.now,
      createdBy: 'st_1',
    }));
  it('round-trips an existing engagement', () => {
    const existing: Engagement = {
      id: 'eng_1',
      clientId: 'flood',
      date: '2026-11-20',
      typeId: 'tpt_meeting',
      subject: 'Workshop',
      notes: 'Notes',
      internalAttendeeIds: ['st_1'],
      externalAttendeeNames: ['A. Guest'],
      stakeholderIds: ['p1'],
      projectIds: ['o1'],
      shownProjectIds: ['o9'],
      links: [{ id: 'l1', label: 'Deck', url: 'https://example.org/deck' }],
      tagIds: ['tag_key'],
      fields: { channel: ['in_person'] },
      createdAt: '2026-11-20T10:00:00.000Z',
      createdBy: 'st_2',
    };
    expect(draftToEngagement(draftFromEngagement(existing), { ...meta, prev: existing })).toEqual({
      ...existing,
      updatedAt: meta.now,
    });
  });
});
