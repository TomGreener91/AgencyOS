<template>
  <div class="mb-4 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
    <div class="min-w-0">
      <h1>{{ title }}</h1>
      <p v-if="description" class="muted mt-1">{{ description }}</p>
    </div>
    <div
      v-if="$slots.actions"
      class="flex w-full shrink-0 flex-wrap items-center gap-3 whitespace-nowrap sm:w-auto"
    >
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
  defineProps<{
    title: string;
    description?: string;
  }>();
</script>
