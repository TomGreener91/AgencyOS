import { formatDateKey } from '@/utils/date';
import { formatDate } from '@/utils/format';

/**
 * Appends a dated, attributed update to a touchpoint's notes so information can be added without editing the record.
 */
export const appendNoteUpdate = (
  notes: string,
  update: string,
  author: string,
  at: Date,
): string => {
  const text = update.trim();
  if (!text) return notes;
  const entry = `Update ${formatDate(formatDateKey(at))} (${author}): ${text}`;
  return notes.trim() ? `${notes.trimEnd()}\n\n${entry}` : entry;
};
