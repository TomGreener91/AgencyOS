<template>
  <div ref="containerRef" class="relative">
    <span v-if="label" :id="labelId" class="label-base">
      {{ label }}
    </span>

    <div
      ref="fieldRef"
      class="relative flex min-h-[38px] w-full flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 shadow-2xs transition-colors hover:border-slate-300"
      :class="[
        isOpen ? 'border-primary ring-primary/15 ring-2' : '',
        disabled ? 'cursor-not-allowed bg-slate-50 opacity-60 hover:border-slate-200' : '',
        triggerClass,
      ]"
    >
      <template v-if="multi && showChips">
        <span
          v-for="option in selectedOptions"
          :key="option.value"
          class="bg-primary inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-white"
        >
          <component
            :is="getIcon(option.icon)"
            v-if="option.icon"
            class="h-3.5 w-3.5"
            aria-hidden="true"
          />
          <span>{{ option.label }}</span>
          <button
            type="button"
            :aria-label="`Remove ${option.label}`"
            class="rounded-full p-0.5 text-white/90 transition-colors hover:bg-blue-700 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            :disabled="disabled"
            @click="emit('remove', option.value)"
          >
            <X class="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      </template>

      <button
        :id="controlId"
        ref="triggerRef"
        type="button"
        role="combobox"
        :aria-labelledby="label ? labelId : undefined"
        :aria-label="label ? undefined : (ariaLabel ?? placeholder)"
        :aria-expanded="isOpen"
        :aria-controls="listboxId"
        aria-haspopup="listbox"
        :aria-activedescendant="activeOptionDomId"
        :aria-required="required || undefined"
        :disabled="disabled"
        class="focus-visible:ring-primary flex flex-1 items-center justify-between gap-2 rounded-md px-0.5 py-0.5 text-start text-sm font-normal outline-none focus-visible:ring-2 disabled:cursor-not-allowed"
        :class="multi && showChips ? 'min-w-[120px]' : 'min-w-0'"
        :title="summaryTitle"
        @click="toggleOpen"
        @keydown="handleTriggerKeydown"
      >
        <span class="truncate" :class="[displayLabelClass, canClear ? 'me-6' : '']">
          {{ displayLabel }}
        </span>
        <ChevronDown
          class="h-4 w-4 shrink-0 text-slate-400 transition-transform"
          :class="isOpen ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </button>
      <button
        v-if="canClear"
        type="button"
        class="focus-visible:ring-primary absolute end-8 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:outline-none"
        :aria-label="`Clear ${label ?? ariaLabel ?? 'selection'}`"
        :title="`Clear ${label ?? ariaLabel ?? 'selection'}`"
        @click="emit('clear')"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>

    <Teleport to="body">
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
          ref="panelRef"
          class="z-[70] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          :style="panelStyle"
        >
          <div v-if="searchable" class="border-b border-slate-100 p-2">
            <div class="relative">
              <Search
                class="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref="searchInputRef"
                v-model="searchTerm"
                type="text"
                :aria-label="`Search ${label ?? ariaLabel ?? 'options'}`"
                placeholder="Search..."
                class="focus:border-primary w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 ps-8 pe-2.5 text-sm text-slate-900 outline-none focus:bg-white"
                @keydown="handleSearchKeydown"
              />
            </div>
          </div>

          <ul
            :id="listboxId"
            role="listbox"
            :aria-label="label ?? ariaLabel ?? placeholder"
            :aria-multiselectable="multi ? 'true' : undefined"
            class="no-scrollbar min-h-0 flex-1 overflow-y-auto p-1.5"
            :class="maxHeight"
          >
            <template v-if="shownOptions.length > 0">
              <template v-for="(option, index) in shownOptions" :key="option.value">
                <li
                  v-if="option.group && option.group !== shownOptions[index - 1]?.group"
                  role="presentation"
                  class="px-2.5 pt-2.5 pb-1 text-xs font-bold tracking-wider text-slate-500 uppercase first:pt-1"
                >
                  {{ option.group }}
                </li>
                <li role="none">
                  <button
                    :id="getOptionDomId(index)"
                    type="button"
                    role="option"
                    :disabled="option.disabled"
                    :aria-selected="selectedValues.includes(option.value)"
                    class="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-start transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
                    :class="[
                      selectedValues.includes(option.value)
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-700 hover:bg-slate-50',
                      highlightedIndex === index && !option.disabled ? 'bg-slate-100' : '',
                    ]"
                    @click="selectOption(option)"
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
                      <span class="truncate text-sm font-medium whitespace-nowrap">{{
                        option.label
                      }}</span>
                      <span
                        v-if="option.subLabel"
                        class="text-xs font-medium tracking-wide text-slate-500 uppercase"
                      >
                        {{ option.subLabel }}
                      </span>
                    </div>
                    <Check
                      v-if="selectedValues.includes(option.value)"
                      class="text-primary ms-2 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              </template>
              <li v-if="hiddenCount > 0" role="presentation" class="muted px-2.5 py-2 text-start">
                Showing {{ shownOptions.length }} of {{ totalLabel }}. Type to narrow the list.
              </li>
            </template>
            <li v-else class="p-6 text-center text-slate-600" role="status">
              <Search class="mx-auto mb-2 h-6 w-6 opacity-40" aria-hidden="true" />
              <p class="text-xs font-semibold tracking-wider uppercase">No matches found</p>
            </li>
          </ul>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
  import { Check, ChevronDown, Search, X } from 'lucide-vue-next';
  import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
  import { useFloatingPanel } from '@/composables/useFloatingPanel';
  import { getIcon } from '@/constants/icons';
  import { SELECT_DISPLAY_KEY } from '@/components/shared/ui/selectDisplay';
  import type { AppSelectOption } from '@/components/shared/ui/selectTypes';
  import { limitOptions } from '@/utils/selectOptions';

  export type { AppSelectOption };

  const props = withDefaults(
    defineProps<{
      options: readonly AppSelectOption[];
      selectedValues: readonly string[];
      multi?: boolean;
      searchable?: boolean;
      placeholder?: string;
      label?: string;
      ariaLabel?: string;
      disabled?: boolean;
      required?: boolean;
      maxHeight?: string;
      id?: string;
      triggerClass?: string;
      /** Shows an × that empties the field; defaults to the surrounding filter panel's setting. */
      clearable?: boolean;
    }>(),
    {
      multi: false,
      searchable: false,
      placeholder: 'Select...',
      label: undefined,
      ariaLabel: undefined,
      disabled: false,
      required: false,
      maxHeight: 'max-h-60',
      id: undefined,
      triggerClass: undefined,
      clearable: undefined,
    },
  );

  const emit = defineEmits<{
    toggle: [value: string];
    remove: [value: string];
    clear: [];
  }>();

  const display = inject(SELECT_DISPLAY_KEY, null);
  const showChips = computed(() => !display?.compact);

  const generatedId = useId();
  const labelId = useId();
  const controlId = computed(() => props.id ?? generatedId);
  const listboxId = useId();
  const optionIdPrefix = useId();

  const isOpen = ref(false);
  const searchTerm = ref('');
  const highlightedIndex = ref(0);
  const containerRef = ref<HTMLElement | null>(null);
  const panelRef = ref<HTMLElement | null>(null);
  const triggerRef = ref<HTMLButtonElement | null>(null);
  const searchInputRef = ref<HTMLInputElement | null>(null);
  const fieldRef = ref<HTMLElement | null>(null);
  const { style: panelStyle, update: updatePanel } = useFloatingPanel(fieldRef, isOpen);

  const selectedOptions = computed(() =>
    props.options.filter((option) => props.selectedValues.includes(option.value)),
  );

  const hasValue = computed(() => selectedOptions.value.some((option) => option.value !== ''));
  const canClear = computed(
    () => (props.clearable ?? display?.clearable ?? false) && hasValue.value && !props.disabled,
  );

  const displayLabel = computed(() => {
    if (!props.multi && selectedOptions.value.length > 0) {
      return selectedOptions.value[0]?.label ?? props.placeholder;
    }
    if (props.multi && selectedOptions.value.length > 0) {
      if (showChips.value) return 'Add another...';
      const [first, ...rest] = selectedOptions.value;
      return rest.length ? `${first?.label} +${rest.length}` : (first?.label ?? props.placeholder);
    }
    return props.placeholder;
  });

  // Compact multi-selects show one line, so the full list goes in the hover text.
  const summaryTitle = computed(() =>
    props.multi && !showChips.value && selectedOptions.value.length > 1
      ? selectedOptions.value.map((option) => option.label).join(', ')
      : undefined,
  );

  const displayLabelClass = computed(() => {
    if (props.multi && !showChips.value && selectedOptions.value.length > 0) {
      return 'font-medium text-slate-900';
    }
    if (!props.multi && selectedOptions.value.length > 0) {
      return selectedOptions.value[0]?.value === ''
        ? 'text-slate-500'
        : 'font-medium text-slate-900';
    }
    return 'text-slate-400';
  });

  const filteredOptions = computed(() => {
    if (!props.searchable) return props.options;
    const q = searchTerm.value.trim().toLowerCase();
    if (!q) return props.options;
    return props.options.filter(
      (option) =>
        option.label.toLowerCase().includes(q) ||
        (option.subLabel && option.subLabel.toLowerCase().includes(q)) ||
        (option.group && option.group.toLowerCase().includes(q)),
    );
  });

  const limited = computed(() =>
    props.searchable
      ? limitOptions(filteredOptions.value)
      : { shown: [...filteredOptions.value], hidden: 0 },
  );
  const shownOptions = computed(() => limited.value.shown);
  const hiddenCount = computed(() => limited.value.hidden);
  const totalLabel = computed(() =>
    (shownOptions.value.length + hiddenCount.value).toLocaleString(),
  );

  const getOptionDomId = (index: number): string => `${optionIdPrefix}_opt_${index}`;

  const activeOptionDomId = computed(() => {
    if (!isOpen.value || shownOptions.value.length === 0) return undefined;
    const bounded = Math.max(0, Math.min(highlightedIndex.value, shownOptions.value.length - 1));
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
    const selectedIdx =
      !props.multi && props.selectedValues.length > 0
        ? shownOptions.value.findIndex((o) => o.value === props.selectedValues[0])
        : -1;
    highlightedIndex.value = selectedIdx >= 0 ? selectedIdx : 0;
    if (props.searchable) {
      await nextTick();
      searchInputRef.value?.focus();
    }
  };

  const toggleOpen = (): void => {
    if (isOpen.value) {
      closeDropdown(false);
    } else {
      void openDropdown();
    }
  };

  const selectOption = (option: AppSelectOption): void => {
    if (option.disabled) return;
    emit('toggle', option.value);
    if (!props.multi) {
      closeDropdown(true);
    }
  };

  const moveHighlight = (delta: number): void => {
    const len = shownOptions.value.length;
    if (len === 0) return;
    highlightedIndex.value = (highlightedIndex.value + delta + len) % len;
  };

  const handleListKeydown = (event: KeyboardEvent): boolean => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveHighlight(1);
      return true;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveHighlight(-1);
      return true;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      highlightedIndex.value = 0;
      return true;
    }
    if (event.key === 'End') {
      event.preventDefault();
      highlightedIndex.value = Math.max(0, shownOptions.value.length - 1);
      return true;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = shownOptions.value[highlightedIndex.value];
      if (target) {
        selectOption(target);
      }
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeDropdown(true);
      return true;
    }
    return false;
  };

  const handleTriggerKeydown = (event: KeyboardEvent): void => {
    if (!isOpen.value) {
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Enter' ||
        event.key === ' '
      ) {
        event.preventDefault();
        void openDropdown();
      }
      return;
    }

    if (event.key === ' ') {
      event.preventDefault();
      const target = shownOptions.value[highlightedIndex.value];
      if (target) {
        selectOption(target);
      }
      return;
    }
    if (event.key === 'Tab') {
      closeDropdown(false);
      return;
    }
    handleListKeydown(event);
  };

  const handleSearchKeydown = (event: KeyboardEvent): void => {
    handleListKeydown(event);
  };

  const handleClickOutside = (event: MouseEvent): void => {
    const target = event.target as Node;
    if (!containerRef.value?.contains(target) && !panelRef.value?.contains(target)) {
      closeDropdown(false);
    }
  };

  watch(filteredOptions, () => {
    if (props.searchable) {
      highlightedIndex.value = 0;
    }
  });

  watch(
    () => props.selectedValues,
    async () => {
      if (!isOpen.value) return;
      await nextTick();
      updatePanel();
    },
  );

  onMounted(() => {
    document.addEventListener('mousedown', handleClickOutside);
  });

  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', handleClickOutside);
  });
</script>
