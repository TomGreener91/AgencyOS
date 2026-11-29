<template>
  <div
    role="radiogroup"
    :aria-label="label"
    class="inline-flex rounded-xl border border-slate-200 bg-white p-1"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="modelValue === option.value"
      class="focus-visible:ring-primary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none motion-safe:transition-colors"
      :class="
        modelValue === option.value
          ? 'bg-slate-900 text-white'
          : 'text-slate-600 hover:bg-slate-100'
      "
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
      <span
        v-if="option.count"
        class="rounded-full px-1.5 text-xs font-bold"
        :class="
          modelValue === option.value ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
        "
        >{{ option.count }}</span
      >
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
  defineProps<{
    modelValue: T;
    options: { value: T; label: string; count?: number }[];
    label: string;
  }>();

  const emit = defineEmits<{ 'update:modelValue': [value: T] }>();
</script>
