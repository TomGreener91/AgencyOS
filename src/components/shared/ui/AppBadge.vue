<template>
  <span
    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
    :class="variantClasses"
  >
    <slot />
  </span>
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  export type BadgeVariant =
    | 'success'
    | 'warning'
    | 'danger'
    | 'neutral'
    | 'info'
    | 'blue'
    | 'emerald'
    | 'amber'
    | 'indigo'
    | 'purple'
    | 'default';

  const props = withDefaults(
    defineProps<{
      variant?: BadgeVariant;
    }>(),
    {
      variant: 'neutral',
    },
  );

  const BADGE_CLASSES: Record<BadgeVariant, string> = {
    success: 'bg-emerald-100 text-emerald-800',
    emerald: 'bg-emerald-100 text-emerald-800',
    warning: 'bg-amber-100 text-amber-800',
    amber: 'bg-amber-100 text-amber-800',
    danger: 'bg-red-100 text-red-800',
    neutral: 'bg-slate-100 text-slate-700',
    default: 'bg-slate-100 text-slate-700',
    info: 'bg-blue-100 text-blue-800',
    blue: 'bg-blue-100 text-blue-800',
    indigo: 'bg-indigo-100 text-indigo-800',
    purple: 'bg-purple-100 text-purple-800',
  };

  const variantClasses = computed(() => BADGE_CLASSES[props.variant] ?? BADGE_CLASSES.neutral);
</script>
