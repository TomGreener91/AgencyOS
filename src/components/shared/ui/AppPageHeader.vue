<template>
  <div class="mb-4 flex items-start justify-between gap-3 sm:items-center sm:gap-4">
    <div class="min-w-0">
      <h1>{{ title }}</h1>
      <p v-if="description" class="muted mt-1">{{ description }}</p>
    </div>
    <div
      v-if="$slots.actions"
      class="flex shrink-0 flex-wrap items-center justify-end gap-2 whitespace-nowrap sm:gap-3 max-sm:[&_:is(a,button)>span]:sr-only"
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
