<template>
  <div ref="containerRef" class="relative">
    <span v-if="label" :id="labelId" class="label-base">
      {{ label }}
    </span>

    <div ref="fieldRef">
      <button
        :id="controlId"
        ref="triggerRef"
        type="button"
        :aria-labelledby="label ? labelId : undefined"
        :aria-label="label ? undefined : ariaLabel"
        :aria-expanded="isOpen"
        aria-haspopup="dialog"
        class="focus-visible:border-primary focus-visible:ring-primary/15 flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 shadow-2xs transition-colors outline-none hover:border-slate-300 focus-visible:ring-2"
        :class="[isOpen ? 'border-primary ring-primary/15 ring-2' : '', triggerClass]"
        @click="toggleOpen"
        @keydown.esc.stop.prevent="closePanel(true)"
      >
        <span class="flex min-w-0 items-center gap-2">
          <Calendar class="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <span class="truncate">{{ triggerLabel }}</span>
        </span>
        <ChevronDown
          class="h-4 w-4 shrink-0 text-slate-400 transition-transform"
          :class="isOpen ? 'rotate-180' : ''"
          aria-hidden="true"
        />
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
          role="dialog"
          :aria-label="label ?? ariaLabel"
          class="z-[70] w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg sm:w-80"
          :style="panelStyle"
        >
          <p class="label-base mb-1.5">Quick ranges</p>
          <div class="grid grid-cols-2 gap-1">
            <button
              v-for="preset in CRM_PERIOD_PRESETS"
              :key="preset.value"
              type="button"
              class="focus-visible:ring-primary rounded-lg px-2.5 py-1.5 text-start text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
              :class="
                modelValue.preset === preset.value
                  ? 'bg-blue-50 font-semibold text-blue-800'
                  : 'text-slate-700 hover:bg-slate-50'
              "
              @click="selectPreset(preset.value)"
            >
              {{ preset.label }}
            </button>
          </div>

          <div class="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
            <p class="label-base mb-0">Custom range</p>
            <div class="grid grid-cols-2 gap-2">
              <label :for="fromId" class="block">
                <span class="mb-1 block text-xs font-medium text-slate-600">From</span>
                <input :id="fromId" v-model="customFrom" type="date" class="input-base text-xs" />
              </label>
              <label :for="toId" class="block">
                <span class="mb-1 block text-xs font-medium text-slate-600">To</span>
                <input :id="toId" v-model="customTo" type="date" class="input-base text-xs" />
              </label>
            </div>
            <p v-if="rangeInvalid" class="text-xs font-medium text-red-600">
              End date must be on or after start date.
            </p>
            <AppButton
              variant="primary"
              size="sm"
              class="w-full"
              :disabled="!canApply"
              @click="applyCustom"
            >
              Apply range
            </AppButton>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
  import { Calendar, ChevronDown } from 'lucide-vue-next';
  import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import { useFloatingPanel } from '@/composables/useFloatingPanel';
  import {
    CRM_PERIOD_PRESETS,
    formatDateKey,
    formatDateRangeLabel,
    resolveDateRange,
    type CrmPeriod,
    type DateRangeValue,
  } from '@/utils/date';

  const props = withDefaults(
    defineProps<{
      modelValue: DateRangeValue;
      label?: string;
      ariaLabel?: string;
      id?: string;
      triggerClass?: string;
    }>(),
    {
      label: undefined,
      ariaLabel: 'Date range',
      id: undefined,
      triggerClass: undefined,
    },
  );

  const emit = defineEmits<{
    'update:modelValue': [value: DateRangeValue];
  }>();

  const generatedId = useId();
  const labelId = useId();
  const fromId = useId();
  const toId = useId();
  const controlId = computed(() => props.id ?? generatedId);

  const isOpen = ref(false);
  const customFrom = ref('');
  const customTo = ref('');
  const containerRef = ref<HTMLElement | null>(null);
  const fieldRef = ref<HTMLElement | null>(null);
  const triggerRef = ref<HTMLButtonElement | null>(null);
  const panelRef = ref<HTMLElement | null>(null);
  const { style: panelStyle } = useFloatingPanel(fieldRef, isOpen, 360, 320);

  const triggerLabel = computed(() => formatDateRangeLabel(props.modelValue, 'title'));
  const rangeInvalid = computed(() =>
    Boolean(customFrom.value && customTo.value && customFrom.value > customTo.value),
  );
  const canApply = computed(() =>
    Boolean(customFrom.value && customTo.value && !rangeInvalid.value),
  );

  const syncCustomInputs = (): void => {
    const { start, end } = resolveDateRange(props.modelValue, new Date());
    customFrom.value = formatDateKey(start);
    customTo.value = formatDateKey(end);
  };

  const closePanel = (restoreFocus = false): void => {
    isOpen.value = false;
    if (restoreFocus) {
      triggerRef.value?.focus();
    }
  };

  const toggleOpen = (): void => {
    if (isOpen.value) {
      closePanel(false);
      return;
    }
    syncCustomInputs();
    isOpen.value = true;
  };

  const selectPreset = (preset: CrmPeriod): void => {
    emit('update:modelValue', { preset });
    closePanel(true);
  };

  const applyCustom = (): void => {
    if (!canApply.value) return;
    emit('update:modelValue', { preset: 'custom', from: customFrom.value, to: customTo.value });
    closePanel(true);
  };

  const handleClickOutside = (event: MouseEvent): void => {
    const target = event.target as Node;
    if (!containerRef.value?.contains(target) && !panelRef.value?.contains(target)) {
      closePanel(false);
    }
  };

  // On the document so it runs before a surrounding AppModal's window listener, which it stops.
  const handleEscape = (event: KeyboardEvent): void => {
    if (!isOpen.value || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closePanel(true);
  };

  watch(
    () => props.modelValue,
    () => {
      if (isOpen.value) syncCustomInputs();
    },
  );

  onMounted(() => {
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
  });

  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', handleClickOutside);
    document.removeEventListener('keydown', handleEscape);
  });
</script>
