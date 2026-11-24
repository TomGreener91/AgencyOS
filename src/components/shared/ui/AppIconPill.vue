<template>
  <div
    class="inline-flex items-center rounded-full"
    :class="[sizeStyles.outer, colorStyles.bg]"
    aria-hidden="true"
  >
    <component :is="icon" class="ms-[15%]" :class="[sizeStyles.icon, colorStyles.text]" />
  </div>
</template>

<script setup lang="ts">
  import { computed, type Component } from 'vue';
  import { UI_COLOR_MAP, type UiColor } from '@/components/shared/ui/uiColors';

  const props = withDefaults(
    defineProps<{
      icon: Component;
      color?: UiColor;
      size?: 'sm' | 'md' | 'lg';
    }>(),
    {
      color: 'blue',
      size: 'md',
    },
  );

  const SIZE_MAP = {
    sm: { outer: 'h-8 w-12', icon: 'h-4 w-4' },
    md: { outer: 'h-10 w-16', icon: 'h-5 w-5' },
    lg: { outer: 'h-12 w-20', icon: 'h-6 w-6' },
  };

  const colorStyles = computed(() => UI_COLOR_MAP[props.color] ?? UI_COLOR_MAP.blue);
  const sizeStyles = computed(() => SIZE_MAP[props.size]);
</script>
