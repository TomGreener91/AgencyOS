<template>
  <div ref="rootRef" class="relative w-full sm:w-80">
    <Search
      class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
      aria-hidden="true"
    />
    <input
      :id="inputId"
      ref="inputRef"
      v-model="query"
      type="search"
      role="combobox"
      aria-label="Search the CRM"
      autocomplete="off"
      :aria-expanded="isOpen"
      :aria-controls="listId"
      :aria-activedescendant="isOpen && results.length ? optionId(highlighted) : undefined"
      aria-autocomplete="list"
      placeholder="Search people, organisations…  ( / )"
      class="input-base ps-9"
      @focus="isOpen = true"
      @keydown="onKeydown"
    />
    <ul
      v-if="isOpen && query.trim()"
      :id="listId"
      role="listbox"
      aria-label="Search results"
      class="absolute inset-x-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
    >
      <li v-if="results.length === 0" class="px-3 py-2 text-sm text-slate-600">No matches.</li>
      <li
        v-for="(result, index) in results"
        :id="optionId(index)"
        :key="`${result.kind}-${result.id}`"
        role="option"
        tabindex="-1"
        :aria-selected="index === highlighted"
        class="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm"
        :class="
          index === highlighted ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
        "
        @mousedown.prevent="go(result)"
        @mousemove="highlighted = index"
      >
        <component
          :is="KIND_ICONS[result.kind]"
          class="motion-icon-pop h-4 w-4 shrink-0"
          aria-hidden="true"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">{{ result.label }}</span>
          <span v-if="result.subLabel" class="block truncate text-xs text-slate-500">
            {{ result.subLabel }}
          </span>
        </span>
        <span class="text-xs text-slate-500">{{ KIND_LABELS[result.kind] }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
  import { Building2, Search, Target, User } from 'lucide-vue-next';
  import { onBeforeUnmount, onMounted, ref, useId, type Component } from 'vue';
  import { useCrmSearch } from '@/composables/useCrmSearch';
  import type { CrmSearchResult } from '@/utils/crmSearch';

  const KIND_ICONS: Record<CrmSearchResult['kind'], Component> = {
    person: User,
    organisation: Building2,
    opportunity: Target,
  };
  const KIND_LABELS: Record<CrmSearchResult['kind'], string> = {
    person: 'Person',
    organisation: 'Organisation',
    opportunity: 'Opportunity',
  };

  const inputId = useId();
  const listId = useId();
  const rootRef = ref<HTMLElement | null>(null);
  const inputRef = ref<HTMLInputElement | null>(null);

  const { query, results, highlighted, isOpen, go, onKeydown, onGlobalKeydown } =
    useCrmSearch(inputRef);

  const optionId = (index: number): string => `${listId}-opt-${index}`;

  const onDocumentClick = (event: MouseEvent): void => {
    if (!rootRef.value?.contains(event.target as Node)) isOpen.value = false;
  };

  onMounted(() => {
    document.addEventListener('keydown', onGlobalKeydown);
    document.addEventListener('mousedown', onDocumentClick);
  });
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onGlobalKeydown);
    document.removeEventListener('mousedown', onDocumentClick);
  });
</script>
