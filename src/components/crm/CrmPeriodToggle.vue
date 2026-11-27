<template>
  <div
    role="radiogroup"
    aria-label="Time period"
    class="inline-flex rounded-xl border border-slate-200 bg-white p-1"
  >
    <button
      v-for="option in OPTIONS"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="modelValue === option.value"
      class="focus-visible:ring-primary rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
      :class="
        modelValue === option.value
          ? 'bg-slate-900 text-white'
          : 'text-slate-600 hover:bg-slate-100'
      "
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
  import type { CrmPeriod } from '@/utils/date';

  defineProps<{ modelValue: CrmPeriod }>();
  const emit = defineEmits<{ 'update:modelValue': [value: CrmPeriod] }>();

  const OPTIONS: { value: CrmPeriod; label: string }[] = [
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'quarter', label: 'Quarter' },
    { value: 'year', label: 'Year' },
  ];
</script>
