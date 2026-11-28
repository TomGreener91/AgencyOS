import { describe, expect, it } from 'vitest';
import { appendNoteUpdate } from '@/utils/touchpointNotes';

const at = new Date(2026, 10, 28, 9, 30);

describe('appendNoteUpdate', () => {
  it('adds a dated, attributed update after the existing notes', () =>
    expect(appendNoteUpdate('Met at the depot.', '  Sent the deck.  ', 'Sam Lee', at)).toBe(
      'Met at the depot.\n\nUpdate 28 Nov 2026 (Sam Lee): Sent the deck.',
    ));
  it('starts the notes when there were none', () =>
    expect(appendNoteUpdate('', 'Called back.', 'Sam Lee', at)).toBe(
      'Update 28 Nov 2026 (Sam Lee): Called back.',
    ));
  it('leaves the notes unchanged for an empty update', () =>
    expect(appendNoteUpdate('Existing', '   ', 'Sam Lee', at)).toBe('Existing'));
});
