<template>
  <div class="motion-safe:animate-in motion-safe:fade-in space-y-6 pb-20" :class="className">
    <div
      v-if="$slots.header"
      class="bg-bg-base sticky -top-4 z-20 -mx-4 -mt-4 border-b px-4 pt-4 pb-4 transition-all duration-200 md:-top-8 md:-mx-8 md:-mt-8 md:px-8 md:pt-8"
      :class="[isScrolled ? 'border-slate-200 shadow-sm' : 'border-transparent', headerClassName]"
    >
      <slot name="header" />
    </div>
    <slot />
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
