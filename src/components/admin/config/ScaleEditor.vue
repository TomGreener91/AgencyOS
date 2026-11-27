<template>
  <fieldset class="space-y-3">
    <legend class="label-base">{{ label }}</legend>
    <div class="grid grid-cols-2 gap-3 sm:max-w-xs">
      <label :for="`${id}-min`" class="block">
        <span class="text-xs font-semibold text-slate-600">Lowest</span>
        <input
          :id="`${id}-min`"
          type="number"
          class="input-base"
          :value="modelValue.min"
          :disabled="disabled"
          @input="update({ min: toInt(($event.target as HTMLInputElement).value) })"
        />
      </label>
      <label :for="`${id}-max`" class="block">
        <span class="text-xs font-semibold text-slate-600">Highest</span>
        <input
          :id="`${id}-max`"
          type="number"
          class="input-base"
          :value="modelValue.max"
          :disabled="disabled"
          @input="update({ max: toInt(($event.target as HTMLInputElement).value) })"
        />
      </label>
    </div>
    <div v-if="steps.length" class="grid gap-2 sm:grid-cols-3">
      <label v-for="step in steps" :key="step" :for="`${id}-label-${step}`" class="block">
        <span class="text-xs font-semibold text-slate-600">Label for {{ step }}</span>
        <input
          :id="`${id}-label-${step}`"
          type="text"
          class="input-base"
          :value="modelValue.labels[step] ?? ''"
          :disabled="disabled"
          @input="setLabel(step, ($event.target as HTMLInputElement).value)"
        />
      </label>
    </div>
    <p v-else class="muted">Set a range of up to 11 steps to add labels.</p>
  </fieldset>
</template>

<script setup lang="ts">
  import { computed, useId } from 'vue';
  import type { RatingScale } from '@/types';

  const props = withDefaults(
    defineProps<{ modelValue: RatingScale; label: string; disabled?: boolean }>(),
    { disabled: false },
  );

  const emit = defineEmits<{ 'update:modelValue': [value: RatingScale] }>();
  const id = useId();

  const steps = computed(() => {
    const { min, max } = props.modelValue;
    if (!(max > min) || max - min > 10) return [];
    return Array.from({ length: max - min + 1 }, (_, i) => min + i);
  });

  const toInt = (raw: string): number => Math.trunc(Number(raw) || 0);

  const update = (patch: Partial<RatingScale>): void => {
    const next = { ...props.modelValue, ...patch };
    const labels = Object.fromEntries(
      Object.entries(next.labels).filter(
        ([key]) => Number(key) >= next.min && Number(key) <= next.max,
      ),
    );
    emit('update:modelValue', { ...next, labels });
  };

  const setLabel = (step: number, text: string): void => {
    const labels = { ...props.modelValue.labels };
    if (text.trim()) labels[step] = text;
    else delete labels[step];
    update({ labels });
  };
</script>
