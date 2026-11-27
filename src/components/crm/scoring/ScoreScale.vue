<template>
  <div>
    <p :id="labelId" class="mb-2 text-sm font-semibold text-slate-800">{{ label }}</p>
    <div
      role="radiogroup"
      :aria-labelledby="labelId"
      :aria-readonly="readonly || undefined"
      class="relative flex items-start justify-between gap-1"
    >
      <span class="absolute inset-x-4 top-[1.125rem] h-px bg-slate-300" aria-hidden="true" />
      <div v-for="value in values" :key="value" class="flex min-w-0 flex-1 flex-col items-center">
        <button
          :ref="(el) => setDotRef(value, el)"
          type="button"
          role="radio"
          class="score-dot"
          :class="
            value === modelValue
              ? [styles.bg, styles.text, 'border-current shadow-sm']
              : 'border-slate-300 bg-white text-slate-500'
          "
          :aria-checked="value === modelValue"
          :aria-label="ariaLabelFor(value)"
          :tabindex="value === focusValue ? 0 : -1"
          :disabled="readonly && value !== modelValue"
          @click="select(value)"
          @keydown="onKeydown"
        >
          {{ value }}
        </button>
        <span
          class="mt-1.5 text-center text-xs leading-tight italic"
          :class="value === modelValue ? 'font-semibold text-slate-800' : 'text-slate-500'"
        >
          {{ scale.labels[value] ?? '' }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, useId, type ComponentPublicInstance } from 'vue';
  import { UI_COLOR_MAP, type UiColor } from '@/components/shared/ui/uiColors';
  import type { RatingScale } from '@/types/scoring';

  const props = withDefaults(
    defineProps<{
      scale: RatingScale;
      modelValue?: number;
      color: UiColor;
      label: string;
      readonly?: boolean;
    }>(),
    { modelValue: undefined, readonly: false },
  );

  const emit = defineEmits<{ 'update:modelValue': [value: number | undefined] }>();

  const labelId = useId();
  const dotRefs = new Map<number, HTMLButtonElement>();

  const styles = computed(() => UI_COLOR_MAP[props.color] ?? UI_COLOR_MAP.blue);

  const values = computed(() => {
    const { min, max } = props.scale;
    if (!(max >= min) || max - min > 20) return [];
    return Array.from({ length: max - min + 1 }, (_, i) => min + i);
  });

  const focusValue = computed(() => props.modelValue ?? values.value[0]);

  const setDotRef = (value: number, el: Element | ComponentPublicInstance | null): void => {
    if (el instanceof HTMLButtonElement) dotRefs.set(value, el);
    else dotRefs.delete(value);
  };

  const ariaLabelFor = (value: number): string => {
    const text = props.scale.labels[value];
    return text ? `${value} – ${text}` : String(value);
  };

  const select = (value: number): void => {
    if (props.readonly) return;
    emit('update:modelValue', value === props.modelValue ? undefined : value);
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (props.readonly) return;
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowUp';
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowDown';
    if (!forward && !back) return;
    event.preventDefault();
    const index = values.value.indexOf(focusValue.value ?? values.value[0]);
    const nextIndex = Math.min(values.value.length - 1, Math.max(0, index + (forward ? 1 : -1)));
    const next = values.value[nextIndex];
    emit('update:modelValue', next);
    dotRefs.get(next)?.focus();
  };
</script>
