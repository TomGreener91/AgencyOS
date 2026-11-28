import type { LevelHistoryEntry, LevelSubject } from '../types';

const at = (date: string): string => `${date}T10:00:00.000Z`;

/** Sample relationship steps, written as the stages they were drafted in, mapped to relationship levels. */
export const STEP_LEVEL = {
  identified: 0,
  contacted: 1,
  met: 2,
  engaged: 3,
  advocate: 4,
} as const;

export type SeedStep = keyof typeof STEP_LEVEL;

/** A sample importance rating for a person or organisation on a date. */
export type SeedImportance = {
  subject: LevelSubject;
  subjectId: string;
  date: string;
  importance: number;
};

/** Builds relationship-level history for one person from their dated steps, oldest first. */
export const relationshipPath = (
  stakeholderId: string,
  path: Array<[SeedStep, string]>,
  changedBy = 'st_10',
): LevelHistoryEntry[] =>
  path.map(([step, date], i) => {
    const previous = i > 0 ? path[i - 1] : undefined;
    return {
      id: `lvl_${stakeholderId}_${step}`,
      subjectType: 'stakeholder',
      subjectId: stakeholderId,
      level: 'relationship',
      ...(previous ? { from: STEP_LEVEL[previous[0]] } : {}),
      to: STEP_LEVEL[step],
      changedAt: at(date),
      changedBy,
    };
  });

/** Builds importance history from dated ratings, each subject's entries chained oldest first. */
export const importanceHistory = (ratings: SeedImportance[]): LevelHistoryEntry[] => {
  const last = new Map<string, number>();
  return [...ratings]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((r, i) => {
      const key = `${r.subject}:${r.subjectId}`;
      const from = last.get(key);
      last.set(key, r.importance);
      if (from === r.importance) return [];
      return [
        {
          id: `lvl_imp_${r.subjectId}_${i}`,
          subjectType: r.subject,
          subjectId: r.subjectId,
          level: 'importance' as const,
          ...(from !== undefined ? { from } : {}),
          to: r.importance,
          changedAt: at(r.date),
          changedBy: 'st_9',
        },
      ];
    });
};

/** The latest value of each subject's level in a history, keyed "subjectType:subjectId". */
export const latestLevels = (
  history: LevelHistoryEntry[],
  level: LevelHistoryEntry['level'],
): Map<string, number> => {
  const latest = new Map<string, { at: string; to: number }>();
  for (const h of history) {
    if (h.level !== level) continue;
    const key = `${h.subjectType}:${h.subjectId}`;
    const current = latest.get(key);
    if (!current || h.changedAt >= current.at) latest.set(key, { at: h.changedAt, to: h.to });
  }
  return new Map([...latest].map(([key, v]) => [key, v.to]));
};
