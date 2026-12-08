import { describe, expect, it } from 'vitest';
import type { ActionItem } from '@/types';
import { actionFromDraft, draftFromAction, validateActionDraft } from '@/utils/actionForm';

const now = '2026-11-27T12:00:00.000Z';

const fromTouchpoint: ActionItem = {
  id: 'a1',
  text: 'Send deck',
  dueDate: '2026-12-01',
  ownerId: 'st_1',
  touchpointId: 'tp',
  organisationId: 'uk',
  personIds: ['p1'],
  createdAt: '2026-11-20T09:00:00.000Z',
  createdBy: 'st_2',
};

describe('validateActionDraft', () => {
  it('needs a title, a due date and an owner', () =>
    expect(
      validateActionDraft({
        text: ' ',
        description: '',
        dueDate: '',
        ownerId: '',
        personIds: [],
        done: false,
      }),
    ).toEqual(['Give the action a title.', 'Choose a due date.', 'Choose an owner.']));
  it('accepts a complete draft', () =>
    expect(
      validateActionDraft({
        text: 'Call',
        description: '',
        dueDate: '2026-12-01',
        ownerId: 'st_1',
        personIds: [],
        done: false,
      }),
    ).toEqual([]));
});

describe('actionFromDraft', () => {
  it('builds a stand-alone action linked to the chosen unit and people', () =>
    expect(
      actionFromDraft(
        {
          text: ' Call Robin ',
          description: ' Bring the bid outline ',
          dueDate: '2026-12-02',
          ownerId: 'st_1',
          organisationId: 'riv',
          personIds: ['p3'],
          done: false,
        },
        { id: 'new', now },
      ),
    ).toEqual({
      id: 'new',
      text: 'Call Robin',
      description: 'Bring the bid outline',
      dueDate: '2026-12-02',
      ownerId: 'st_1',
      organisationId: 'riv',
      personIds: ['p3'],
      createdAt: now,
      createdBy: '',
    }));
  it('keeps a touchpoint action’s organisation and history', () => {
    const draft = { ...draftFromAction(fromTouchpoint), organisationId: 'other' };
    expect(actionFromDraft(draft, { prev: fromTouchpoint, id: 'x', now })).toEqual(fromTouchpoint);
  });
  it('lets a touchpoint action’s people differ from the touchpoint’s', () => {
    const draft = { ...draftFromAction(fromTouchpoint), personIds: ['p9'] };
    expect(actionFromDraft(draft, { prev: fromTouchpoint, id: 'x', now }).personIds).toEqual([
      'p9',
    ]);
  });
  it('stamps completion when ticked, keeps it while ticked and clears it when reopened', () => {
    const done = actionFromDraft(
      { ...draftFromAction(fromTouchpoint), done: true },
      { prev: fromTouchpoint, id: 'x', now },
    );
    expect(done.completedAt).toBe(now);
    const kept = actionFromDraft(draftFromAction(done), {
      prev: done,
      id: 'x',
      now: '2026-12-01T00:00:00.000Z',
    });
    expect(kept.completedAt).toBe(now);
    expect(
      actionFromDraft({ ...draftFromAction(done), done: false }, { prev: done, id: 'x', now }),
    ).not.toHaveProperty('completedAt');
  });
});
