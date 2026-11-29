<template>
  <div
    v-if="interactive"
    role="button"
    tabindex="0"
    class="card-surface focus-visible:ring-primary cursor-pointer transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
    :class="accentColor ? 'border-s-4' : ''"
    :style="accentColor ? { borderInlineStartColor: accentColor } : undefined"
    @click="emit('select')"
    @keydown.enter.prevent="emit('select')"
    @keydown.space.prevent="emit('select')"
  >
    <div
      v-if="title || description || $slots.header || $slots.action"
      class="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100"
      :class="headerPaddingClass"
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
    <div class="flex flex-1 flex-col" :class="bodyPaddingClass">
      <slot />
    </div>
  </div>

  <div
    v-else
    class="card-surface"
    :class="accentColor ? 'border-s-4' : ''"
    :style="accentColor ? { borderInlineStartColor: accentColor } : undefined"
  >
    <div
      v-if="title || description || $slots.header || $slots.action"
      class="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100"
      :class="headerPaddingClass"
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
    <div class="flex flex-1 flex-col" :class="bodyPaddingClass">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  const props = withDefaults(
    defineProps<{
      title?: string;
      description?: string;
      noPadding?: boolean;
      padding?: 'none' | 'sm' | 'md';
      interactive?: boolean;
      accentColor?: string;
    }>(),
    {
      title: undefined,
      description: undefined,
      noPadding: false,
      padding: 'md',
      interactive: false,
      accentColor: undefined,
    },
  );

  const emit = defineEmits<{
    select: [];
  }>();

  const resolvedPadding = computed(() => (props.noPadding ? 'none' : props.padding));
  const bodyPaddingClass = computed(() => {
    if (resolvedPadding.value === 'none') return '';
    return resolvedPadding.value === 'sm' ? 'p-4' : 'p-6';
  });
  const headerPaddingClass = computed(() =>
    resolvedPadding.value === 'sm' ? 'px-4 py-3' : 'px-6 py-4',
  );
</script>
