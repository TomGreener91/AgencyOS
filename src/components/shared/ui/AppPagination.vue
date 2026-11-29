<template>
  <nav
    v-if="page.total > 0"
    :aria-label="label"
    class="flex flex-wrap items-center justify-between gap-3"
  >
    <p class="text-xs font-medium text-slate-600" aria-live="polite">
      Showing {{ page.from }}–{{ page.to }} of {{ page.total }}{{ noun ? ` ${noun}` : '' }}
    </p>
    <div v-if="page.totalPages > 1" class="flex flex-wrap items-center gap-1">
      <button
        type="button"
        class="btn-secondary px-2.5 py-1.5 text-xs"
        :disabled="page.page <= 1"
        @click="go(page.page - 1)"
      >
        <ChevronLeft class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        <span class="sr-only sm:not-sr-only">Previous</span>
      </button>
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
      <button
        type="button"
        class="btn-secondary px-2.5 py-1.5 text-xs"
        :disabled="page.page >= page.totalPages"
        @click="go(page.page + 1)"
      >
        <span class="sr-only sm:not-sr-only">Next</span>
        <ChevronRight class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
  import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
  import { computed, nextTick, watch } from 'vue';
  import { pageNumbers, type Page } from '@/utils/pagination';

  const props = withDefaults(
    defineProps<{
      page: Page<unknown>;
      label?: string;
      noun?: string;
      /** Id of the list's container, scrolled into view after changing page. */
      anchorId?: string;
    }>(),
    { label: 'Pagination', noun: undefined, anchorId: undefined },
  );

  const emit = defineEmits<{ change: [page: number] }>();

  const numbers = computed(() => pageNumbers(props.page.page, props.page.totalPages));
  let scrollPending = false;

  // Scroll once the new page has rendered; the page can arrive asynchronously (e.g. via the URL).
  watch(
    () => props.page.page,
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
    if (target === props.page.page) return;
    scrollPending = true;
    emit('change', target);
  };
</script>
