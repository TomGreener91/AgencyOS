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
 * Returns the subset of tag ids flagged as featured (shown as icons in compact views).
 */
export const featuredTagIds = (ids: string[], ctx: TagContext): string[] =>
  ids.filter((id) => {
    const tag = ctx.tags.get(id);
    return Boolean(tag && readAttr<boolean>(tag, CONFIG_LISTS.tags, 'featured'));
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
