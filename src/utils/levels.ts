import { LEVEL_VALUES } from '@/config/defaults';
import type { ConfigItem } from '@/types';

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
