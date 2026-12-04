import { computed, ref, watch, type Ref, type WatchSource } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { paginate } from '@/utils/pagination';

/** Default page sizes: 12 suits card grids of 2, 3 or 4 columns; touchpoints are long, so their list is shortest. */
export const PAGE_SIZE = { cards: 12, touchpoints: 10, actions: 15 } as const;

/** Shorter pages for the lists inside a person or organisation page, so each section stays compact. */
export const DETAIL_PAGE_SIZE = { touchpoints: 5, projects: 10, people: 10 } as const;

/**
 * Shows a long list one page at a time; with `queryKey` the page lives in the URL (so back/forward
 * and shared links keep it), and `resetOn` returns to page one whenever filters change.
 */
export const usePagination = <T>(
  source: Ref<readonly T[]>,
  options: { pageSize: number; queryKey?: string; resetOn?: WatchSource<unknown> },
) => {
  const route = options.queryKey ? useRoute() : null;
  const router = options.queryKey ? useRouter() : null;
  const localPage = ref(1);

  const requested = computed(() => {
    if (!route || !options.queryKey) return localPage.value;
    const raw = route.query[options.queryKey];
    const value = Number(Array.isArray(raw) ? raw[0] : raw);
    return Number.isInteger(value) && value > 1 ? value : 1;
  });

  const page = computed(() => paginate(source.value, requested.value, options.pageSize));

  /** Moves to a page; page one is left out of the URL to keep links clean. */
  const setPage = (next: number): void => {
    if (!route || !router || !options.queryKey) {
      localPage.value = next;
      return;
    }
    const { [options.queryKey]: _current, ...rest } = route.query;
    void router.replace({ query: next > 1 ? { ...rest, [options.queryKey]: String(next) } : rest });
  };

  if (options.resetOn) {
    watch(options.resetOn, () => {
      if (requested.value !== 1) setPage(1);
    });
  }

  return { page, setPage };
};
