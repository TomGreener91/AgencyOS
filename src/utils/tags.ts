import { CONFIG_LISTS } from '@/config/configLists';
import type { ConfigItem, TagAlertLevel, TaggableEntity } from '@/types/config';
import { readAttr } from '@/utils/configItems';

export type TagContext = { tags: Map<string, ConfigItem>; groups: Map<string, ConfigItem> };

export type TagAlert = {
  tagId: string;
  tagName: string;
  level: Exclude<TagAlertLevel, 'none'>;
  message: string;
};

const ALERT_RANK: Record<TagAlert['level'], number> = { danger: 0, warning: 1, info: 2 };

const groupAppliesTo = (group: ConfigItem): string[] =>
  readAttr<string[]>(group, CONFIG_LISTS.tagGroups, 'appliesTo') ?? [];

const groupSelection = (group: ConfigItem | undefined): 'single' | 'multi' =>
  group
    ? (readAttr<'single' | 'multi'>(group, CONFIG_LISTS.tagGroups, 'selection') ?? 'multi')
    : 'multi';

/**
 * Lists tags usable on an entity type (active tags in active groups that apply to it), plus kept current ids.
 */
export const tagsApplicableTo = (
  entity: TaggableEntity,
  ctx: TagContext,
  keepIds: string[] = [],
): ConfigItem[] => {
  const keep = new Set(keepIds);
  const eligible = [...ctx.tags.values()].filter((tag) => {
    if (keep.has(tag.id)) return true;
    if (tag.archived) return false;
    const group = tag.parentId ? ctx.groups.get(tag.parentId) : undefined;
    if (!group || group.archived) return false;
    return groupAppliesTo(group).includes(entity);
  });
  const groupOrder = (tag: ConfigItem): number =>
    (tag.parentId ? ctx.groups.get(tag.parentId)?.order : undefined) ?? Number.MAX_SAFE_INTEGER;
  return eligible.sort(
    (a, b) => groupOrder(a) - groupOrder(b) || a.order - b.order || a.name.localeCompare(b.name),
  );
};

/**
 * Adds or removes a tag; in single-select groups, adding replaces any other tag from that group.
 */
export const toggleTag = (currentIds: string[], tagId: string, ctx: TagContext): string[] => {
  if (currentIds.includes(tagId)) return currentIds.filter((id) => id !== tagId);
  const tag = ctx.tags.get(tagId);
  const group = tag?.parentId ? ctx.groups.get(tag.parentId) : undefined;
  const kept =
    groupSelection(group) === 'single'
      ? currentIds.filter((id) => ctx.tags.get(id)?.parentId !== tag?.parentId)
      : currentIds;
  return [...kept, tagId];
};

/**
 * Keeps the tags that exist and are active, in the order given, for icon rows on cards and lists.
 */
export const visibleTagIds = (ids: string[], ctx: TagContext): string[] =>
  ids.filter((id) => {
    const tag = ctx.tags.get(id);
    return Boolean(tag && !tag.archived);
  });

/**
 * Collects alert banners for a set of tags, deduplicated and ordered by severity.
 */
export const collectTagAlerts = (tagIds: string[], ctx: TagContext): TagAlert[] => {
  const alerts = new Map<string, TagAlert>();
  for (const id of tagIds) {
    if (alerts.has(id)) continue;
    const tag = ctx.tags.get(id);
    if (!tag) continue;
    const level = readAttr<TagAlertLevel>(tag, CONFIG_LISTS.tags, 'alertLevel') ?? 'none';
    if (level === 'none') continue;
    const message = readAttr<string | undefined>(tag, CONFIG_LISTS.tags, 'alertMessage');
    alerts.set(id, { tagId: id, tagName: tag.name, level, message: message?.trim() || tag.name });
  }
  return [...alerts.values()].sort((a, b) => ALERT_RANK[a.level] - ALERT_RANK[b.level]);
};

/**
 * Reports whether any alert requires explicit acknowledgement.
 */
export const hasDangerAlert = (alerts: TagAlert[]): boolean =>
  alerts.some((alert) => alert.level === 'danger');

/**
 * Maps alert tags on enclosing units (outermost first) to the nearest unit's name, so inherited risks stay visible.
 */
export const inheritedAlertSources = (
  units: { name: string; tagIds?: string[] }[],
  ownTagIds: string[],
  ctx: TagContext,
): Record<string, string> => {
  const own = new Set(ownTagIds);
  const sources: Record<string, string> = {};
  for (const unit of units) {
    for (const { tagId } of collectTagAlerts(unit.tagIds ?? [], ctx)) {
      if (!own.has(tagId)) sources[tagId] = unit.name;
    }
  }
  return sources;
};

export const TAG_SHORT_CODE_MAX = 3;

/**
 * Returns a tag's or option's short code (e.g. "EU" for a region), capped and upper-cased, for chips that show text instead of an icon.
 */
export const itemShortCode = (item: ConfigItem): string | undefined => {
  const code = item.attrs?.shortCode;
  const trimmed = typeof code === 'string' ? code.trim() : '';
  return trimmed ? trimmed.slice(0, TAG_SHORT_CODE_MAX).toUpperCase() : undefined;
};

/**
 * Builds a fallback chip code from a name's initials ("North America" -> "NA") when an item has no icon or short code.
 */
export const initialsCode = (name: string): string =>
  name
    .split(/s+/)
    .filter(Boolean)
    .slice(0, TAG_SHORT_CODE_MAX)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

/**
 * Builds a tag icon's hover text so icon-only tags still carry their alert message or description.
 */
export const tagHoverText = (tag: ConfigItem, inheritedFrom?: string): string => {
  const level = readAttr<TagAlertLevel>(tag, CONFIG_LISTS.tags, 'alertLevel') ?? 'none';
  const alertMessage =
    level === 'none'
      ? undefined
      : readAttr<string | undefined>(tag, CONFIG_LISTS.tags, 'alertMessage')?.trim();
  const detail = alertMessage || tag.description?.trim();
  const label = inheritedFrom ? `${tag.name} (from ${inheritedFrom})` : tag.name;
  return detail && detail !== tag.name ? `${label}: ${detail}` : label;
};

/** One compact chip on a card: a tag, or a custom-field answer shown like one. */
export type CardChip = {
  id: string;
  name: string;
  /** Hover and screen-reader text. */
  title: string;
  color?: ConfigItem['color'];
  icon?: ConfigItem['icon'];
  /** Text shown instead of an icon. */
  code?: string;
};
