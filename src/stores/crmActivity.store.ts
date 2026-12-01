// The session's cache of CRM activity read by direct queries and the list callables: timeline and
// list pages, counts, touchpoints and their actions (spec §9). Entries expire after five minutes or when the caller's version (a
// subject's `syncAt`) changes, and this browser's own saves patch or drop them via `noteWriteSet`.
import { defineStore } from 'pinia';
import { ref } from 'vue';
import * as activityService from '@/services/crmActivity.service';
import type { TimelineCursor, TimelineSubject } from '@/services/crmActivity.service';
import * as listsService from '@/services/crmLists.service';
import type { ActionsPageInput, ListPage, TouchpointsPageInput } from '@/services/crmLists.service';
import type { ActionItem, Engagement } from '@/types';
import { createActivityCache, type ActivityCache } from '@/utils/activityCache';
import type { CrmWriteSet } from '@/utils/crmWrites';

type Version = string | number | undefined;
type TimelinePage = { items: Engagement[]; next?: TimelineCursor };

const subjectKey = (subject: TimelineSubject): string =>
  `${subject.kind}:${subject.id}:${subject.kind === 'unit' ? subject.includeSubUnits : false}`;

/** Rows per timeline page unless a caller asks for another size. */
export const TIMELINE_PAGE_SIZE = 25;

const byDueDate = (a: ActionItem, b: ActionItem): number => a.dueDate.localeCompare(b.dueDate);

/**
 * Serves touchpoints, actions, timeline pages and counts from direct queries, cached for the session.
 */
export const useCrmActivityStore = defineStore('crmActivity', () => {
  const pages = createActivityCache<TimelinePage>();
  const counts = createActivityCache<number>();
  const touchpoints = createActivityCache<Engagement>();
  const actions = createActivityCache<ActionItem>();
  const actionLists = createActivityCache<ActionItem[]>();
  const touchpointLists = createActivityCache<ListPage<Engagement>>();
  const actionPages = createActivityCache<ListPage<ActionItem>>();
  /** Bumps on every local write, so open timelines reload from their first page. */
  const revision = ref(0);

  const cached = async <T>(
    cache: ActivityCache<T>,
    key: string,
    version: Version,
    load: () => Promise<T>,
  ): Promise<T> => {
    const hit = cache.get(key, version);
    if (hit !== undefined) return hit;
    const value = await load();
    cache.set(key, value, version);
    return value;
  };

  /** Reads one timeline page (from cache when the version matches) and caches its touchpoints. */
  const timelinePage = async (
    subject: TimelineSubject,
    pageIndex: number,
    after?: TimelineCursor,
    version?: Version,
    pageSize = TIMELINE_PAGE_SIZE,
  ): Promise<TimelinePage> => {
    const key = `timeline:${subjectKey(subject)}:${pageSize}:${pageIndex}`;
    const page = await cached(pages, key, version, () =>
      activityService.fetchTimelinePage(subject, { pageSize, after }),
    );
    for (const item of page.items) touchpoints.set(item.id, item);
    return page;
  };

  /** Counts a subject's touchpoints, cached per version. */
  const timelineTotal = (subject: TimelineSubject, version?: Version): Promise<number> =>
    cached(counts, `count:${subjectKey(subject)}:all`, version, () =>
      activityService.countTimeline(subject),
    );

  /** Counts a subject's touchpoints dated within `range`, cached per version. */
  const timelineCount = (
    subject: TimelineSubject,
    range: { from: string; to: string },
    version?: Version,
  ): Promise<number> =>
    cached(counts, `count:${subjectKey(subject)}:${range.from}:${range.to}`, version, () =>
      activityService.countTimeline(subject, range),
    );

  /** Counts a unit's open actions due before `today`, cached per version. */
  const overdueActionCount = (
    scope: { unitId: string; includeSubUnits: boolean },
    today: string,
    version?: Version,
  ): Promise<number> => {
    const subject: TimelineSubject = {
      kind: 'unit',
      id: scope.unitId,
      includeSubUnits: scope.includeSubUnits,
    };
    return cached(counts, `overdue:${subjectKey(subject)}:${today}`, version, () =>
      activityService.countOpenOverdueActions(scope, today),
    );
  };

  /** Counts the staff member's open and overdue actions, cached until this browser saves. */
  const ownActionCounts = async (
    staffId: string,
    today: string,
  ): Promise<{ open: number; overdue: number }> => {
    const [open, overdue] = await Promise.all([
      cached(counts, `own:${staffId}:open`, undefined, () =>
        activityService.countOwnOpenActions(staffId),
      ),
      cached(counts, `own:${staffId}:overdue:${today}`, undefined, () =>
        activityService.countOwnOverdueActions(staffId, today),
      ),
    ]);
    return { open, overdue };
  };

  /** Reads one Touchpoints list page (cached by request for five minutes) and caches its rows. */
  const touchpointsPage = async (input: TouchpointsPageInput): Promise<ListPage<Engagement>> => {
    const page = await cached(touchpointLists, JSON.stringify(input), undefined, () =>
      listsService.queryTouchpointsPage(input),
    );
    for (const item of page.items) touchpoints.set(item.id, item);
    return page;
  };

  /** Reads one Actions list page (cached by request for five minutes) and caches its rows. */
  const actionsPage = async (input: ActionsPageInput): Promise<ListPage<ActionItem>> => {
    const page = await cached(actionPages, JSON.stringify(input), undefined, () =>
      listsService.queryActionsPage(input),
    );
    for (const item of page.items) actions.set(item.id, item);
    return page;
  };

  /** Returns a touchpoint from cache or Firestore; `undefined` when it doesn't exist. */
  const touchpoint = async (id: string): Promise<Engagement | undefined> => {
    const hit = touchpoints.get(id);
    if (hit) return hit;
    const found = await activityService.fetchTouchpoint(id);
    if (found) touchpoints.set(id, found);
    return found;
  };

  /** Returns an action from cache or Firestore; `undefined` when it doesn't exist. */
  const action = async (id: string): Promise<ActionItem | undefined> => {
    const hit = actions.get(id);
    if (hit) return hit;
    const found = await activityService.fetchAction(id);
    if (found) actions.set(id, found);
    return found;
  };

  /** Returns the actions of the given touchpoints by due date, querying only the uncached ones. */
  const actionsFor = async (touchpointIds: readonly string[]): Promise<ActionItem[]> => {
    const ids = [...new Set(touchpointIds)];
    const missing = ids.filter((id) => actionLists.get(id) === undefined);
    if (missing.length) {
      const fetched = await activityService.fetchActionsForTouchpoints(missing);
      for (const id of missing) {
        actionLists.set(
          id,
          fetched.filter((a) => a.touchpointId === id),
        );
      }
      for (const a of fetched) actions.set(a.id, a);
    }
    return ids.flatMap((id) => actionLists.get(id) ?? []).sort(byDueDate);
  };

  const dropPerson = (id: string): void => {
    const segment = `:person:${id}:`;
    const match = (key: string) => key.includes(segment);
    pages.deleteWhere(match);
    counts.deleteWhere(match);
  };

  // A local write's scope fields are stamped later by the triggers, so its units (and their
  // ancestors) aren't known here: every unit page and count is dropped instead.
  const dropUnits = (): void => {
    const match = (key: string) => key.includes(':unit:');
    pages.deleteWhere(match);
    counts.deleteWhere(match);
  };

  const patchActionLists = (saved: ActionItem[], deletedIds: Set<string>): void => {
    const changed = new Set([...deletedIds, ...saved.map((a) => a.id)]);
    const listIds = new Set(saved.flatMap((a) => (a.touchpointId ? [a.touchpointId] : [])));
    for (const a of [...deletedIds].map((id) => actions.get(id))) {
      if (a?.touchpointId) listIds.add(a.touchpointId);
    }
    for (const id of listIds) {
      const list = actionLists.get(id);
      if (!list) continue;
      const kept = list.filter((a) => !changed.has(a.id));
      actionLists.set(id, [...kept, ...saved.filter((a) => a.touchpointId === id)].sort(byDueDate));
    }
  };

  /**
   * Applies this browser's committed write: patches cached records and drops affected pages and counts.
   */
  const noteWriteSet = (set: CrmWriteSet): void => {
    const deletedTouchpoints = set.deleteEngagementIds.map((id) => touchpoints.get(id));
    const deletedActions = new Set(set.deleteActionIds);
    const people = new Set([
      ...set.engagements.flatMap((e) => [
        ...(e.stakeholderIds ?? []),
        ...(touchpoints.get(e.id)?.stakeholderIds ?? []),
      ]),
      ...deletedTouchpoints.flatMap((e) => e?.stakeholderIds ?? []),
      ...set.actions.flatMap((a) => [
        ...a.stakeholderIds,
        ...(actions.get(a.id)?.stakeholderIds ?? []),
      ]),
      ...set.deleteActionIds.flatMap((id) => actions.get(id)?.stakeholderIds ?? []),
    ]);

    patchActionLists(set.actions, deletedActions);
    for (const e of set.engagements) touchpoints.set(e.id, e);
    for (const id of set.deleteEngagementIds) {
      touchpoints.delete(id);
      actionLists.delete(id);
    }
    for (const a of set.actions) actions.set(a.id, a);
    for (const id of deletedActions) actions.delete(id);

    for (const id of people) dropPerson(id);
    dropUnits();
    counts.deleteWhere((key) => key.startsWith('own:'));
    touchpointLists.clear();
    actionPages.clear();
    revision.value += 1;
  };

  /** Empties every activity cache. */
  const clear = (): void => {
    const caches = [pages, counts, touchpoints, actions, actionLists, touchpointLists, actionPages];
    for (const cache of caches) cache.clear();
    revision.value += 1;
  };

  return {
    revision,
    timelinePage,
    timelineTotal,
    timelineCount,
    overdueActionCount,
    ownActionCounts,
    touchpointsPage,
    actionsPage,
    touchpoint,
    action,
    actionsFor,
    noteWriteSet,
    clear,
  };
});
