<template>
  <div
    class="p-8 text-center"
    :class="
      dashed ? 'rounded-xl border border-dashed border-slate-200 bg-slate-50/70' : 'card-surface'
    "
  >
    <component
      :is="icon"
      v-if="icon"
      class="mx-auto mb-2.5 h-8 w-8 text-slate-400"
      aria-hidden="true"
    />
    <p class="text-sm font-medium text-slate-600">{{ message }}</p>
    <div v-if="$slots.action" class="mt-4 flex justify-center">
      <slot name="action" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { Component } from 'vue';

  withDefaults(
    defineProps<{
      message: string;
      icon?: Component;
      dashed?: boolean;
    }>(),
    {
      icon: undefined,
      dashed: false,
    },
  );
</script>
