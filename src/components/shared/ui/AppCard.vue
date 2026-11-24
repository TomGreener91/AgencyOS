<template>
  <div
    v-if="interactive"
    role="button"
    tabindex="0"
    class="card-surface focus-visible:ring-primary cursor-pointer transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
    @click="emit('select')"
    @keydown.enter.prevent="emit('select')"
    @keydown.space.prevent="emit('select')"
  >
    <div
      v-if="title || description || $slots.header || $slots.action"
      class="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-6 py-4"
    >
      <div class="min-w-0">
        <slot name="header">
          <h2 v-if="title" class="text-lg font-semibold text-slate-900">{{ title }}</h2>
          <p v-if="description" class="muted mt-1">{{ description }}</p>
        </slot>
      </div>
      <div v-if="$slots.action" class="shrink-0">
        <slot name="action" />
      </div>
    </div>
    <div class="flex flex-1 flex-col" :class="noPadding ? '' : 'p-6'">
      <slot />
    </div>
  </div>

  <div v-else class="card-surface">
    <div
      v-if="title || description || $slots.header || $slots.action"
      class="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-6 py-4"
    >
      <div class="min-w-0">
        <slot name="header">
          <h2 v-if="title" class="text-lg font-semibold text-slate-900">{{ title }}</h2>
          <p v-if="description" class="muted mt-1">{{ description }}</p>
        </slot>
      </div>
      <div v-if="$slots.action" class="shrink-0">
        <slot name="action" />
      </div>
    </div>
    <div class="flex flex-1 flex-col" :class="noPadding ? '' : 'p-6'">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
  withDefaults(
    defineProps<{
      title?: string;
      description?: string;
      noPadding?: boolean;
      interactive?: boolean;
    }>(),
    {
      title: undefined,
      description: undefined,
      noPadding: false,
      interactive: false,
    },
  );

  const emit = defineEmits<{
    select: [];
  }>();
</script>
