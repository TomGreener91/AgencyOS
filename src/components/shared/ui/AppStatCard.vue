<template>
  <AppCard
    v-if="variant === 'standard'"
    no-padding
    class="border-s-4 p-5 lg:p-6"
    :class="styles.borderStart"
  >
    <div v-if="icon" class="mb-4">
      <AppIconPill :icon="icon" :color="color" />
    </div>
    <div class="mb-1 truncate text-sm font-medium text-slate-600">{{ title }}</div>
    <div class="truncate text-2xl font-black tracking-tight text-slate-900 lg:text-3xl">
      {{ value }}
    </div>
    <div v-if="subtitle" class="mt-2 truncate text-xs font-medium text-slate-600">
      {{ subtitle }}
    </div>
  </AppCard>

  <AppCard
    v-else-if="variant === 'horizontal'"
    no-padding
    class="border-s-4 p-4"
    :class="styles.borderStart"
  >
    <div class="flex items-center">
      <div v-if="icon" class="me-4 rounded-full p-3" :class="styles.bg" aria-hidden="true">
        <component :is="icon" class="h-6 w-6" :class="styles.text" />
      </div>
      <div class="min-w-0 flex-1">
        <div class="truncate text-2xl font-bold text-slate-900">{{ value }}</div>
        <div class="truncate text-xs font-bold text-slate-600 uppercase">{{ title }}</div>
        <div v-if="subtitle" class="mt-0.5 truncate text-xs text-slate-600">{{ subtitle }}</div>
      </div>
    </div>
  </AppCard>

  <AppCard v-else no-padding class="border-s-4 p-4" :class="styles.borderStart">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <div class="mb-1 truncate text-xs font-bold tracking-wide text-slate-600 uppercase">
          {{ title }}
        </div>
        <div class="truncate text-xl leading-none font-bold text-slate-900 sm:text-2xl">
          {{ value }}
        </div>
        <div v-if="subtitle" class="mt-1.5 truncate text-xs text-slate-600">{{ subtitle }}</div>
      </div>
      <div v-if="icon" class="shrink-0 rounded-lg p-2" :class="styles.bg" aria-hidden="true">
        <component :is="icon" class="h-4 w-4" :class="styles.text" />
      </div>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import { computed, type Component } from 'vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppIconPill from '@/components/shared/ui/AppIconPill.vue';
  import { UI_COLOR_MAP, type UiColor } from '@/components/shared/ui/uiColors';

  export type StatCardVariant = 'compact' | 'standard' | 'horizontal';

  const props = withDefaults(
    defineProps<{
      title: string;
      value: string | number;
      subtitle?: string;
      icon?: Component;
      color?: UiColor;
      variant?: StatCardVariant;
    }>(),
    {
      subtitle: undefined,
      icon: undefined,
      color: 'blue',
      variant: 'compact',
    },
  );

  const styles = computed(() => UI_COLOR_MAP[props.color] ?? UI_COLOR_MAP.blue);
</script>
