import type { ConfigAttrValue, ConfigItem, ConfigListDefinition } from '@/types/config';

const normaliseName = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Sorts config items by order then name for ordered lists, or by name otherwise, without mutating input.
 */
export const sortConfigItems = (items: ConfigItem[], ordered: boolean): ConfigItem[] =>
  [...items].sort((x, y) => {
    if (ordered && x.order !== y.order) return x.order - y.order;
    return x.name.localeCompare(y.name);
  });

/**
 * Filters out archived items while keeping a record's current value selectable.
 */
export const activeItems = (items: ConfigItem[], keepId?: string): ConfigItem[] =>
  items.filter((item) => !item.archived || item.id === keepId);

/**
 * Finds another item with the same name, ignoring case and whitespace differences.
 */
export const findDuplicateByName = (
  items: ConfigItem[],
  name: string,
  excludeId?: string,
): ConfigItem | undefined => {
  const target = normaliseName(name);
  return items.find((item) => item.id !== excludeId && normaliseName(item.name) === target);
};

/**
 * Produces a display label for a config reference, flagging archived and missing items.
 */
export const resolveConfigLabel = (
  lookup: Map<string, ConfigItem>,
  id?: string,
): { label: string; archived: boolean; missing: boolean } => {
  if (!id) return { label: '—', archived: false, missing: true };
  const item = lookup.get(id);
  if (!item) return { label: 'Unknown', archived: false, missing: true };
  if (item.archived) return { label: `${item.name} (archived)`, archived: true, missing: false };
  return { label: item.name, archived: false, missing: false };
};

/**
 * Returns the order value for appending a new item to the end of a list.
 */
export const nextOrder = (items: ConfigItem[]): number =>
  items.reduce((max, item) => Math.max(max, item.order), 0) + 1;

/**
 * Reads a typed attribute from a config item, falling back to the list definition's default.
 */
export const readAttr = <T extends ConfigAttrValue | undefined>(
  item: ConfigItem,
  definition: ConfigListDefinition,
  key: string,
): T => {
  const stored = item.attrs?.[key];
  if (stored !== undefined) return stored as T;
  return definition.attrs.find((attr) => attr.key === key)?.default as T;
};
