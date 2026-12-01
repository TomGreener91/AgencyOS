import { LEVEL_VALUES } from '@/config/defaults';
import type {
  ConfigItem,
  LevelDirection,
  LevelHistoryEntry,
  LevelKind,
  LevelSubject,
} from '@/types';

type Levels = { relationshipLevel?: number; importanceLevel?: number };

const FIELD_FOR: Record<LevelKind, keyof Levels> = {
  relationship: 'relationshipLevel',
  importance: 'importanceLevel',
};

/** Filter and grouping key for a level value; records without a level use "unset". */
export const levelKey = (value: number | undefined): string =>
  value === undefined ? 'unset' : String(value);

/**
 * Names a level from the admin-defined names (stored with order = level), or shows the bare number.
 */
export const levelLabel = (value: number | undefined, names: ConfigItem[]): string => {
  if (value === undefined) return 'Not set';
  return names.find((n) => n.order === value)?.name.trim() || String(value);
};

/**
 * Lists the six level choices for a select, adding admin names where set.
 */
export const levelOptions = (names: ConfigItem[]): Array<{ value: number; label: string }> =>
  LEVEL_VALUES.map((value) => {
    const name = names.find((n) => n.order === value)?.name.trim();
    return { value, label: name ? `${value} · ${name}` : String(value) };
  });

/** Says which way a level moved, stored on the entry so Insights can count moves without comparing fields. */
export const levelDirection = (from: number | undefined, to: number): LevelDirection => {
  if (from === undefined || from === to) return 'set';
  return to > from ? 'up' : 'down';
};

/**
 * Builds history entries for each level that changed between two versions of a person or organisation.
 */
export const planLevelHistory = (
  prev: Levels | undefined,
  next: Levels,
  meta: {
    subjectType: LevelSubject;
    subjectId: string;
    changedBy: string;
    now: string;
    newId: () => string;
  },
): LevelHistoryEntry[] =>
  (['relationship', 'importance'] as const).flatMap((level) => {
    const field = FIELD_FOR[level];
    const to = next[field];
    const from = prev?.[field];
    if (to === undefined || to === from) return [];
    return [
      {
        id: meta.newId(),
        subjectType: meta.subjectType,
        subjectId: meta.subjectId,
        level,
        ...(from !== undefined ? { from } : {}),
        to,
        direction: levelDirection(from, to),
        changedAt: meta.now,
        changedBy: meta.changedBy,
      },
    ];
  });
