<template>
  <div class="mt-auto pt-3">
    <div
      class="-mx-4 -mb-4 flex items-center justify-between gap-2 rounded-b-[11px] border-t px-4 py-2.5 text-xs"
      :class="TONE_CLASSES[tone]"
    >
      <span class="flex min-w-0 items-center gap-1.5">
        <component :is="icon" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span class="truncate"><slot /></span>
      </span>
      <span v-if="label" class="shrink-0 font-semibold" :class="TONE_TEXT[labelTone ?? tone]">
        {{ label }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { Component } from 'vue';
  import type { CardTone } from '@/utils/cardStatus';

  withDefaults(
    defineProps<{ icon: Component; tone?: CardTone; label?: string; labelTone?: CardTone }>(),
    { tone: 'neutral', label: undefined, labelTone: undefined },
  );

  const TONE_CLASSES: Record<CardTone, string> = {
    neutral: 'border-slate-100 bg-slate-50/70 text-slate-600',
    warning: 'border-amber-100 bg-amber-50 text-amber-800',
    danger: 'border-red-100 bg-red-50 text-red-700',
  };

  const TONE_TEXT: Record<CardTone, string> = {
    neutral: 'text-slate-700',
    warning: 'text-amber-700',
    danger: 'text-red-700',
  };
</script>
