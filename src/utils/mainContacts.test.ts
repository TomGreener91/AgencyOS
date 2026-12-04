import { describe, expect, it } from 'vitest';
import { mainContactChanges } from '@/utils/mainContacts';

describe('mainContactChanges', () => {
  it('lists the people to flag and to unflag', () => {
    expect(mainContactChanges(['p1', 'p2'], ['p2', 'p3'])).toEqual({
      add: ['p3'],
      remove: ['p1'],
    });
  });

  it('changes nothing when the selection is the same, whatever the order', () => {
    expect(mainContactChanges(['p1', 'p2'], ['p2', 'p1'])).toEqual({ add: [], remove: [] });
  });

  it('ignores a repeated id in the new selection', () => {
    expect(mainContactChanges([], ['p1', 'p1'])).toEqual({ add: ['p1'], remove: [] });
  });
});
