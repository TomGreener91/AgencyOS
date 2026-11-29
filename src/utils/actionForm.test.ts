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
  clientId: 'uk',
  stakeholderIds: ['p1'],
  createdAt: '2026-11-20T09:00:00.000Z',
  createdBy: 'st_2',
};

describe('validateActionDraft', () => {
  it('needs text, a due date and an owner', () =>
    expect(
      validateActionDraft({ text: ' ', dueDate: '', ownerId: '', stakeholderIds: [], done: false }),
    ).toEqual(['Describe the action.', 'Choose a due date.', 'Choose an owner.']));
  it('accepts a complete draft', () =>
    expect(
      validateActionDraft({
        text: 'Call',
        dueDate: '2026-12-01',
        ownerId: 'st_1',
        stakeholderIds: [],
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
          dueDate: '2026-12-02',
          ownerId: 'st_1',
          clientId: 'riv',
          stakeholderIds: ['p3'],
          done: false,
        },
        { id: 'new', now },
      ),
    ).toEqual({
      id: 'new',
      text: 'Call Robin',
      dueDate: '2026-12-02',
      ownerId: 'st_1',
      clientId: 'riv',
      stakeholderIds: ['p3'],
      createdAt: now,
      createdBy: '',
    }));
  it('keeps a touchpoint action’s links and history', () => {
    const draft = { ...draftFromAction(fromTouchpoint), clientId: 'other', stakeholderIds: [] };
    expect(actionFromDraft(draft, { prev: fromTouchpoint, id: 'x', now })).toEqual(fromTouchpoint);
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
