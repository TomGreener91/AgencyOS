<template>
  <div
    role="radiogroup"
    :aria-label="label"
    class="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="modelValue === option.value"
      class="focus-visible:ring-primary flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none motion-safe:transition-colors"
      :class="
        modelValue === option.value
          ? 'bg-slate-900 text-white shadow-2xs'
          : 'text-slate-600 hover:bg-slate-100'
      "
      @click="emit('update:modelValue', option.value)"
    >
      <component :is="option.icon" v-if="option.icon" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{{ option.label }}</span>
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
  import type { Component } from 'vue';

  defineProps<{
    modelValue: T;
    options: readonly { value: T; label: string; count?: number; icon?: Component }[];
    label: string;
  }>();

  const emit = defineEmits<{ 'update:modelValue': [value: T] }>();
</script>
