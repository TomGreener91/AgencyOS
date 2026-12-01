<template>
  <nav
    v-if="cursor ? cursor.items.length > 0 : page && page.total > 0"
    :aria-label="label"
    class="flex flex-wrap items-center justify-between gap-3"
  >
    <p class="text-xs font-medium text-slate-600" aria-live="polite">{{ summary }}</p>
    <div v-if="cursor" class="flex flex-wrap items-center gap-1">
      <AppButton size="sm" :disabled="!cursor.hasPrev" @click="step('prev')">
        <ChevronLeft class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        <span class="sr-only sm:not-sr-only">Previous</span>
      </AppButton>
      <AppButton size="sm" :disabled="!cursor.hasNext" @click="step('next')">
        <span class="sr-only sm:not-sr-only">Next</span>
        <ChevronRight class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
      </AppButton>
    </div>
    <div v-else-if="page && page.totalPages > 1" class="flex flex-wrap items-center gap-1">
      <AppButton size="sm" :disabled="page.page <= 1" @click="go(page.page - 1)">
        <ChevronLeft class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        <span class="sr-only sm:not-sr-only">Previous</span>
      </AppButton>
      <template v-for="(entry, index) in numbers" :key="`${entry}-${index}`">
        <span v-if="entry === 'gap'" class="px-1 text-xs text-slate-500" aria-hidden="true">…</span>
        <button
          v-else
          type="button"
          class="focus-visible:ring-primary min-w-8 rounded-lg px-2 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none motion-safe:transition-colors"
          :class="
            entry === page.page ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
          "
          :aria-current="entry === page.page ? 'page' : undefined"
          :aria-label="`Page ${entry}`"
          @click="go(entry)"
        >
          {{ entry }}
        </button>
      </template>
      <AppButton size="sm" :disabled="page.page >= page.totalPages" @click="go(page.page + 1)">
        <span class="sr-only sm:not-sr-only">Next</span>
        <ChevronRight class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
      </AppButton>
    </div>
  </nav>
</template>

<script setup lang="ts">
  import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
  import { computed, nextTick, watch } from 'vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import { cursorRangeLabel, pageNumbers, type CursorPage, type Page } from '@/utils/pagination';

  const props = withDefaults(
    defineProps<{
      /** A numbered page; pass this or `cursor`. */
      page?: Page<unknown>;
      /** A cursor page from a server query: shows Previous and Next only. */
      cursor?: CursorPage<unknown>;
      label?: string;
      noun?: string;
      /** Id of the list's container, scrolled into view after changing page. */
      anchorId?: string;
    }>(),
    {
      page: undefined,
      cursor: undefined,
      label: 'Pagination',
      noun: undefined,
      anchorId: undefined,
    },
  );

  const emit = defineEmits<{ change: [page: number]; prev: []; next: [] }>();

  const numbers = computed(() =>
    props.page ? pageNumbers(props.page.page, props.page.totalPages) : [],
  );
  const summary = computed(() => {
    if (props.cursor) return cursorRangeLabel(props.cursor, props.noun);
    if (!props.page) return '';
    const { from, to, total } = props.page;
    return `Showing ${from}–${to} of ${total}${props.noun ? ` ${props.noun}` : ''}`;
  });
  let scrollPending = false;

  // Scroll once the new page has rendered; the page can arrive asynchronously (e.g. via the URL).
  watch(
    () => props.page?.page ?? props.cursor?.from,
    async () => {
      if (!scrollPending || !props.anchorId) return;
      scrollPending = false;
      await nextTick();
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document
        .getElementById(props.anchorId)
        ?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    },
  );

  const go = (target: number): void => {
    if (target === props.page?.page) return;
    scrollPending = true;
    emit('change', target);
  };

  const step = (direction: 'prev' | 'next'): void => {
    scrollPending = true;
    if (direction === 'prev') emit('prev');
    else emit('next');
  };
</script>
