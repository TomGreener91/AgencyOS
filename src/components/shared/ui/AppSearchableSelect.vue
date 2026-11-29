<template>
  <div ref="containerRef" class="relative">
    <span v-if="label" :id="labelId" class="label-base">
      {{ label }}
    </span>

    <div
      ref="fieldRef"
      class="flex min-h-[48px] w-full flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 transition-all"
      :class="isOpen ? 'border-primary ring-primary/20 bg-white ring-2' : ''"
    >
      <span
        v-for="option in selectedOptions"
        :key="option.id"
        class="bg-primary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-white shadow-sm"
      >
        <component
          :is="getIcon(option.icon)"
          v-if="option.icon"
          class="h-3.5 w-3.5"
          aria-hidden="true"
        />
        <span>{{ option.label }}</span>
        <button
          v-if="multi"
          type="button"
          :aria-label="`Remove ${option.label}`"
          class="rounded-full p-0.5 text-white/90 transition-colors hover:bg-blue-700 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          :disabled="disabled"
          @click="removeOption(option.id)"
        >
          <X class="h-3 w-3" aria-hidden="true" />
        </button>
      </span>

      <button
        :id="controlId"
        ref="triggerRef"
        type="button"
        role="combobox"
        :aria-labelledby="label ? labelId : undefined"
        :aria-label="label ? undefined : placeholder"
        :aria-expanded="isOpen"
        :aria-controls="listboxId"
        aria-haspopup="listbox"
        :aria-activedescendant="activeOptionDomId"
        :disabled="disabled"
        class="focus-visible:ring-primary flex min-w-[140px] flex-1 items-center justify-between gap-2 rounded-lg px-1 py-1 text-start text-sm font-medium outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
        @click="toggleOpen"
        @keydown="handleTriggerKeydown"
      >
        <span :class="selectedOptions.length > 0 && !multi ? 'text-slate-900' : 'text-slate-500'">
          {{
            !multi && selectedOptions.length === 1
              ? selectedOptions[0]?.label
              : multi && selectedOptions.length > 0
                ? 'Add another...'
                : placeholder
          }}
        </span>
        <ChevronDown
          class="h-4 w-4 shrink-0 text-slate-500 transition-transform"
          :class="isOpen ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </button>
    </div>

    <Transition
      enter-active-class="motion-safe:transition motion-safe:duration-150"
      enter-from-class="opacity-0 -translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="motion-safe:transition motion-safe:duration-100"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="isOpen"
        class="z-[70] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        :style="panelStyle"
      >
        <div class="border-b border-slate-100 p-2">
          <div class="relative">
            <Search
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              ref="searchInputRef"
              v-model="searchTerm"
              type="text"
              :aria-label="`Search ${label ?? 'options'}`"
              placeholder="Search..."
              class="focus:border-primary w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-sm text-slate-900 outline-none focus:bg-white"
              @keydown="handleSearchKeydown"
            />
          </div>
        </div>

        <ul
          :id="listboxId"
          role="listbox"
          :aria-label="label ?? placeholder"
          :aria-multiselectable="multi ? 'true' : undefined"
          class="no-scrollbar min-h-0 flex-1 overflow-y-auto p-2"
          :class="maxHeight"
        >
          <template v-if="filteredOptions.length > 0">
            <template v-for="(option, index) in filteredOptions" :key="option.id">
              <li
                v-if="option.group && option.group !== filteredOptions[index - 1]?.group"
                role="presentation"
                class="px-3 pt-3 pb-1 text-xs font-bold tracking-wider text-slate-500 uppercase first:pt-1"
              >
                {{ option.group }}
              </li>
              <li role="none">
                <button
                  :id="getOptionDomId(index)"
                  type="button"
                  role="option"
                  :aria-selected="selectedIds.includes(option.id)"
                  class="flex w-full items-center justify-between rounded-xl p-3 text-start transition-colors focus-visible:outline-none"
                  :class="[
                    selectedIds.includes(option.id)
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-700 hover:bg-slate-50',
                    highlightedIndex === index ? 'ring-primary bg-slate-100 ring-1' : '',
                  ]"
                  @click="toggleOption(option.id)"
                  @keydown.esc.stop.prevent="closeDropdown(true)"
                  @mouseenter="highlightedIndex = index"
                  @focus="highlightedIndex = index"
                >
                  <component
                    :is="getIcon(option.icon)"
                    v-if="option.icon"
                    class="me-2.5 h-4 w-4 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                  <div class="flex min-w-0 flex-1 flex-col">
                    <span class="truncate text-sm font-semibold">{{ option.label }}</span>
                    <span
                      v-if="option.subLabel"
                      class="text-xs font-medium tracking-wide text-slate-600 uppercase"
                    >
                      {{ option.subLabel }}
                    </span>
                  </div>
                  <Check
                    v-if="selectedIds.includes(option.id)"
                    class="text-primary h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </button>
              </li>
            </template>
          </template>
          <li v-else class="p-6 text-center text-slate-600" role="status">
            <Search class="mx-auto mb-2 h-6 w-6 opacity-40" aria-hidden="true" />
            <p class="text-xs font-semibold tracking-wider uppercase">No matches found</p>
          </li>
        </ul>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
  import { Check, ChevronDown, Search, X } from 'lucide-vue-next';
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
  import { useFloatingPanel } from '@/composables/useFloatingPanel';
  import { getIcon } from '@/constants/icons';
  import type { SelectOption } from '@/types';

  const props = withDefaults(
    defineProps<{
      options: SelectOption[];
      modelValue: string[];
      placeholder?: string;
      label?: string;
      multi?: boolean;
      maxHeight?: string;
      disabled?: boolean;
      id?: string;
    }>(),
    {
      placeholder: 'Select options...',
      label: undefined,
      multi: true,
      maxHeight: 'max-h-60',
      disabled: false,
      id: undefined,
    },
  );

  const emit = defineEmits<{
    'update:modelValue': [value: string[]];
  }>();

  const generatedId = useId();
  const labelId = useId();
  const controlId = computed(() => props.id ?? generatedId);
  const listboxId = useId();
  const optionIdPrefix = useId();

  const isOpen = ref(false);
  const searchTerm = ref('');
  const highlightedIndex = ref(0);
  const containerRef = ref<HTMLElement | null>(null);
  const triggerRef = ref<HTMLButtonElement | null>(null);
  const searchInputRef = ref<HTMLInputElement | null>(null);
  const fieldRef = ref<HTMLElement | null>(null);
  const { style: panelStyle, update: updatePanel } = useFloatingPanel(fieldRef, isOpen);

  const selectedIds = computed(() => props.modelValue ?? []);

  const selectedOptions = computed(() =>
    props.options.filter((option) => selectedIds.value.includes(option.id)),
  );

  const filteredOptions = computed(() => {
    const q = searchTerm.value.trim().toLowerCase();
    if (!q) return props.options;
    return props.options.filter(
      (option) =>
        option.label.toLowerCase().includes(q) ||
        (option.subLabel && option.subLabel.toLowerCase().includes(q)) ||
        (option.group && option.group.toLowerCase().includes(q)),
    );
  });

  const getOptionDomId = (index: number): string => `${optionIdPrefix}_opt_${index}`;

  const activeOptionDomId = computed(() => {
    if (!isOpen.value || filteredOptions.value.length === 0) return undefined;
    const bounded = Math.max(0, Math.min(highlightedIndex.value, filteredOptions.value.length - 1));
    return getOptionDomId(bounded);
  });

  const closeDropdown = (restoreFocus = false): void => {
    isOpen.value = false;
    searchTerm.value = '';
    if (restoreFocus) {
      triggerRef.value?.focus();
    }
  };

  const openDropdown = async (): Promise<void> => {
    if (props.disabled) return;
    isOpen.value = true;
    highlightedIndex.value = 0;
    await nextTick();
    searchInputRef.value?.focus();
  };

  const toggleOpen = (): void => {
    if (isOpen.value) {
      closeDropdown(false);
    } else {
      void openDropdown();
    }
  };

  const toggleOption = (id: string): void => {
    if (props.multi) {
      if (selectedIds.value.includes(id)) {
        emit(
          'update:modelValue',
          selectedIds.value.filter((selectedId) => selectedId !== id),
        );
      } else {
        emit('update:modelValue', [...selectedIds.value, id]);
      }
    } else {
      emit('update:modelValue', [id]);
      closeDropdown(true);
    }
  };

  const removeOption = (id: string): void => {
    emit(
      'update:modelValue',
      selectedIds.value.filter((selectedId) => selectedId !== id),
    );
  };

  const moveHighlight = (delta: number): void => {
    const len = filteredOptions.value.length;
    if (len === 0) return;
    highlightedIndex.value = (highlightedIndex.value + delta + len) % len;
  };

  const handleTriggerKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!isOpen.value) {
        void openDropdown();
      }
    } else if (event.key === 'Escape' && isOpen.value) {
      event.preventDefault();
      event.stopPropagation();
      closeDropdown(true);
    }
  };

  const handleSearchKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveHighlight(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveHighlight(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      highlightedIndex.value = 0;
    } else if (event.key === 'End') {
      event.preventDefault();
      highlightedIndex.value = Math.max(0, filteredOptions.value.length - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredOptions.value[highlightedIndex.value];
      if (target) {
        toggleOption(target.id);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDropdown(true);
    }
  };

  const handleClickOutside = (event: MouseEvent): void => {
    if (containerRef.value && !containerRef.value.contains(event.target as Node)) {
      closeDropdown(false);
    }
  };

  watch(filteredOptions, () => {
    highlightedIndex.value = 0;
  });

  watch(selectedIds, async () => {
    if (!isOpen.value) return;
    await nextTick();
    updatePanel();
  });

  onMounted(() => {
    document.addEventListener('mousedown', handleClickOutside);
  });

  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', handleClickOutside);
  });
</script>
