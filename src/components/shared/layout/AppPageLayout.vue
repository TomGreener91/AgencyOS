<template>
  <div class="motion-safe:animate-in motion-safe:fade-in min-h-full">
    <div
      v-if="$slots.header"
      class="bg-bg-base/95 relative z-20 border-b backdrop-blur-sm transition-[border-color,box-shadow] duration-200 lg:sticky lg:top-0"
      :class="[
        isScrolled
          ? 'border-slate-200 shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
          : 'border-transparent',
        headerClassName,
      ]"
    >
      <div class="mx-auto max-w-7xl px-4 pt-4 pb-3 md:px-8 md:pt-6 md:pb-4">
        <slot name="header" />
      </div>
    </div>
    <div
      class="mx-auto max-w-7xl space-y-6 px-4 pb-12 md:px-8"
      :class="[$slots.header ? 'pt-5' : 'pt-4 md:pt-8', className]"
    >
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { inject, ref } from 'vue';
  import { IS_SCROLLED_KEY } from '@/components/shared/layout/layoutKeys';

  withDefaults(
    defineProps<{
      className?: string;
      headerClassName?: string;
    }>(),
    {
      className: '',
      headerClassName: '',
    },
  );

  const isScrolled = inject(IS_SCROLLED_KEY, ref(false));
</script>
