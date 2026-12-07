<template>
  <div>
    <span :id="labelId" class="label-base">{{ label }}</span>
    <div
      v-if="selected"
      class="flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-2xs"
    >
      <MessagesSquare class="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate">
        <span class="font-semibold text-slate-900">{{ selected.subject }}</span>
        <span class="text-slate-500"> · {{ describe(selected) }}</span>
      </span>
      <button
        type="button"
        class="focus-visible:ring-primary rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:outline-none"
        :aria-label="`Unlink ${selected.subject} from ${label}`"
        title="Unlink"
        @click="emit('update:modelValue', undefined)"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
    <div v-else ref="anchorRef" class="relative">
      <Search
        class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
      <input
        v-model="query"
        :aria-labelledby="labelId"
        type="search"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-expanded="isOpen"
        :aria-controls="listId"
        :aria-activedescendant="isOpen && results.length ? optionId(highlighted) : undefined"
        :placeholder="placeholder"
        class="input-base ps-9"
        @focus="open"
        @input="open"
        @keydown="onKeydown"
      />
    </div>
    <Teleport to="body">
      <ul
        v-if="isOpen && !selected"
        :id="listId"
        ref="panelRef"
        role="listbox"
        :aria-label="label"
        class="z-[70] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        :style="panelStyle"
      >
        <li v-if="error" class="px-3 py-2 text-sm text-red-700">{{ error }}</li>
        <li v-else-if="loading && !results.length" class="px-3 py-2 text-sm text-slate-600">
          Searching…
        </li>
        <li v-else-if="!results.length" class="px-3 py-2 text-sm text-slate-600">No matches.</li>
        <li
          v-for="(tp, index) in results"
          :id="optionId(index)"
          :key="tp.id"
          role="option"
          tabindex="-1"
          :aria-selected="index === highlighted"
          class="cursor-pointer rounded-lg px-3 py-2 text-sm"
          :class="index === highlighted ? 'bg-blue-50 text-blue-800' : 'text-slate-700'"
          @mousedown.prevent="choose(tp)"
          @mousemove="highlighted = index"
        >
          <span class="block truncate font-semibold">{{ tp.subject }}</span>
          <span class="block truncate text-xs text-slate-500">{{ describe(tp) }}</span>
        </li>
      </ul>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
  import { MessagesSquare, Search, X } from 'lucide-vue-next';
  import { onBeforeUnmount, ref, useId, watch } from 'vue';
  import { useFloatingPanel } from '@/composables/useFloatingPanel';
  import { useTouchpointSearch } from '@/composables/useTouchpointSearch';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Touchpoint } from '@/types';
  import { formatDate } from '@/utils/format';

  withDefaults(
    defineProps<{
      /** The linked touchpoint, already loaded; undefined shows the search box. */
      selected?: Touchpoint;
      label?: string;
      placeholder?: string;
    }>(),
    {
      selected: undefined,
      label: 'Touchpoint (optional)',
      placeholder: 'Search touchpoints by subject, notes or people…',
    },
  );
  const emit = defineEmits<{ 'update:modelValue': [touchpoint: Touchpoint | undefined] }>();

  const crmStore = useCrmStore();
  const labelId = useId();
  const listId = useId();
  const anchorRef = ref<HTMLElement | null>(null);
  const panelRef = ref<HTMLElement | null>(null);
  const isOpen = ref(false);
  const highlighted = ref(0);
  const { query, results, loading, error, start, stop } = useTouchpointSearch();
  const { style: panelStyle } = useFloatingPanel(anchorRef, isOpen, 320, 320);

  const optionId = (index: number): string => `${listId}-opt-${index}`;
  const describe = (tp: Touchpoint): string =>
    [formatDate(tp.date), crmStore.orgIndex.byId.get(tp.organisationId)?.name]
      .filter(Boolean)
      .join(' · ');

  watch(results, () => {
    highlighted.value = 0;
  });

  const onOutside = (event: MouseEvent): void => {
    const target = event.target as Node;
    if (!anchorRef.value?.contains(target) && !panelRef.value?.contains(target)) close();
  };
  const open = (): void => {
    if (isOpen.value) return;
    isOpen.value = true;
    start();
    document.addEventListener('mousedown', onOutside);
  };
  const close = (): void => {
    isOpen.value = false;
    document.removeEventListener('mousedown', onOutside);
  };

  const choose = (tp: Touchpoint): void => {
    emit('update:modelValue', tp);
    query.value = '';
    close();
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const count = results.value.length;
      if (count) highlighted.value = (highlighted.value + step + count) % count;
    } else if (event.key === 'Enter' && isOpen.value) {
      const tp = results.value[highlighted.value];
      if (tp) {
        event.preventDefault();
        choose(tp);
      }
    } else if (event.key === 'Escape' && isOpen.value) {
      event.stopPropagation();
      close();
    }
  };

  onBeforeUnmount(() => {
    stop();
    close();
  });
</script>
