// Pages a server list (the Touchpoints or Actions list route) with a cursor stack. It reloads from
// the first page when the request changes or this browser saves (the activity store's revision);
// the page number stays out of the URL because a cursor list can only step forwards and back.
import { storeToRefs } from 'pinia';
import { onScopeDispose, ref, watch, type Ref } from 'vue';
import type { ListCursor, ListPage } from '@/services/crmLists.service';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import { createCursorStack } from '@/utils/cursorStack';
import { logger } from '@/utils/logger';
import type { CursorPage } from '@/utils/pagination';

const REQUEST_DEBOUNCE_MS = 250;

const emptyPage = <T>(): CursorPage<T> => ({
  items: [],
  from: 0,
  to: 0,
  hasPrev: false,
  hasNext: false,
});

/**
 * Loads one cursor page at a time from `load`, exposing Previous/Next, the truncation flag and errors.
 */
export const useListPages = <R, T>(
  request: Ref<R | undefined>,
  load: (request: R, cursor: ListCursor | undefined) => Promise<ListPage<T>>,
  opts: { pageSize: number; errorMessage: string },
) => {
  const { revision } = storeToRefs(useCrmActivityStore());
  const cursors = createCursorStack<ListCursor>();
  const page = ref<CursorPage<T>>(emptyPage()) as Ref<CursorPage<T>>;
  const truncated = ref(false);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let nextCursor: ListCursor | undefined;
  let ticket = 0;

  const fetchPage = async (): Promise<void> => {
    const r = request.value;
    const mine = (ticket += 1);
    if (r === undefined) {
      page.value = emptyPage();
      return;
    }
    const pageIndex = cursors.depth();
    loading.value = true;
    try {
      const result = await load(r, cursors.current());
      if (mine !== ticket) return;
      nextCursor = result.nextCursor;
      truncated.value = result.truncated;
      const from = result.items.length ? pageIndex * opts.pageSize + 1 : 0;
      page.value = {
        items: result.items,
        from,
        to: result.items.length ? from + result.items.length - 1 : 0,
        total: result.total,
        hasPrev: pageIndex > 0,
        hasNext: Boolean(result.nextCursor),
      };
      error.value = null;
    } catch (err: unknown) {
      if (mine !== ticket) return;
      logger.error('[crm] list load failed', err);
      error.value = opts.errorMessage;
      useToastStore().error(opts.errorMessage);
    } finally {
      if (mine === ticket) loading.value = false;
    }
  };

  /** Shows the next page, when there is one. */
  const next = async (): Promise<void> => {
    if (!nextCursor) return;
    cursors.push(nextCursor);
    await fetchPage();
  };

  /** Shows the previous page, when there is one. */
  const prev = async (): Promise<void> => {
    if (cursors.depth() === 0) return;
    cursors.pop();
    await fetchPage();
  };

  /** Reloads from the first page. */
  const reload = async (): Promise<void> => {
    cursors.reset();
    await fetchPage();
  };

  // Typing in the search box changes the request per keystroke, so wait for a pause.
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(
    () => JSON.stringify(request.value ?? null),
    () => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), REQUEST_DEBOUNCE_MS);
    },
  );
  watch(revision, () => void reload());
  onScopeDispose(() => clearTimeout(timer));
  void reload();

  return { page, truncated, loading, error, next, prev, reload };
};
