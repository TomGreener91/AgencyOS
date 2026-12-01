import type { LevelSubject } from '../types';

/** A sample importance rating for a person or organisation on a date. */
export type SeedImportance = {
  subject: LevelSubject;
  subjectId: string;
  date: string;
  importance: number;
};

/** The latest sample importance of each subject, keyed "subject:subjectId". */
export const latestImportance = (ratings: SeedImportance[]): Map<string, number> =>
  new Map(
    [...ratings]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => [`${r.subject}:${r.subjectId}`, r.importance]),
  );
