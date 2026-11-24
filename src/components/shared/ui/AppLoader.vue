<template>
  <span role="status" :aria-label="label" class="inline-flex items-center justify-center">
    <Loader2 :size="size" class="motion-safe:animate-spin" :class="colorClass" aria-hidden="true" />
    <span class="sr-only">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
  import { Loader2 } from 'lucide-vue-next';

  withDefaults(
    defineProps<{
      size?: number;
      label?: string;
      colorClass?: string;
    }>(),
    {
      size: 24,
      label: 'Loading',
      colorClass: 'text-primary',
    },
  );
</script>
