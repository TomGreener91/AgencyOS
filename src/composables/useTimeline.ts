// Pages a person's or unit's touchpoints from direct queries through the activity store. The cache
// version is the subject's `syncAt` (for a unit, the newest across its subtree and people), so a
// trigger write elsewhere refreshes the page; this browser's own saves bump the store's revision.
import { storeToRefs } from 'pinia';
import { computed, ref, watch, type Ref } from 'vue';
import type { TimelineCursor, TimelineSubject } from '@/services/crmActivity.service';
import { useCrmStore } from '@/stores/crm.store';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import type { Engagement } from '@/types';
import { createCursorStack } from '@/utils/cursorStack';
import { logger } from '@/utils/logger';
import { descendantIdsOf } from '@/utils/orgTree';
import type { CursorPage } from '@/utils/pagination';

const EMPTY_PAGE: CursorPage<Engagement> = {
  items: [],
  from: 0,
  to: 0,
  hasPrev: false,
  hasNext: false,
};

/** Builds the cache version for a subject: the newest `syncAt` of the records its timeline depends on. */
export const useTimelineVersion = (subject: Ref<TimelineSubject | undefined>) => {
  const { stakeholders, stakeholderLookup, orgIndex } = storeToRefs(useCrmStore());
  return computed(() => {
    const s = subject.value;
    if (!s) return undefined;
    if (s.kind === 'person') return stakeholderLookup.value.get(s.id)?.syncAt;
    const units = s.includeSubUnits ? descendantIdsOf(s.id, orgIndex.value) : new Set([s.id]);
    const stamps = [
      ...[...units].map((id) => orgIndex.value.byId.get(id)?.syncAt),
      ...stakeholders.value.filter((p) => units.has(p.clientId)).map((p) => p.syncAt),
    ];
    return Math.max(0, ...stamps.map((stamp) => stamp ?? 0));
  });
};

/**
 * Pages a subject's touchpoints newest first, reloading from the first page when the subject, its version or a local save changes.
 */
export const useTimeline = (
  subject: Ref<TimelineSubject | undefined>,
  opts: { pageSize: number },
) => {
  const activity = useCrmActivityStore();
  const { revision } = storeToRefs(activity);
  const version = useTimelineVersion(subject);
  const cursors = createCursorStack<TimelineCursor>();
  const page = ref<CursorPage<Engagement>>(EMPTY_PAGE);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let nextCursor: TimelineCursor | undefined;
  let request = 0;

  const load = async (): Promise<void> => {
    const s = subject.value;
    if (!s) {
      page.value = EMPTY_PAGE;
      return;
    }
    const ticket = (request += 1);
    const pageIndex = cursors.depth();
    loading.value = true;
    try {
      const [{ items, next }, total] = await Promise.all([
        activity.timelinePage(s, pageIndex, cursors.current(), version.value, opts.pageSize),
        activity.timelineTotal(s, version.value),
      ]);
      if (ticket !== request) return;
      nextCursor = next;
      const from = items.length ? pageIndex * opts.pageSize + 1 : 0;
      page.value = {
        items,
        from,
        to: items.length ? from + items.length - 1 : 0,
        total,
        hasPrev: pageIndex > 0,
        hasNext: !!next,
      };
      error.value = null;
    } catch (err: unknown) {
      if (ticket !== request) return;
      logger.error('[crm] timeline load failed', err);
      error.value = 'Unable to load touchpoints.';
      useToastStore().error(error.value);
    } finally {
      if (ticket === request) loading.value = false;
    }
  };

  /** Shows the next page, when there is one. */
  const next = async (): Promise<void> => {
    if (!nextCursor) return;
    cursors.push(nextCursor);
    await load();
  };

  /** Shows the previous page, when there is one. */
  const prev = async (): Promise<void> => {
    if (cursors.depth() === 0) return;
    cursors.pop();
    await load();
  };

  /** Reloads from the first page. */
  const reload = async (): Promise<void> => {
    cursors.reset();
    await load();
  };

  watch(
    [() => (subject.value ? JSON.stringify(subject.value) : ''), version, revision],
    () => void reload(),
    { immediate: true },
  );

  return { page, loading, error, next, prev, reload };
};
