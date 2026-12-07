<template>
  <AppBadge v-if="variant" :variant="variant">{{ ACTION_URGENCY_LABELS[urgency] }}</AppBadge>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import type { ActionItem } from '@/types';
  import { ACTION_URGENCY_LABELS, actionUrgency } from '@/utils/actionFilters';

  const props = defineProps<{ action: ActionItem }>();

  const VARIANTS = {
    overdue: 'danger',
    soon: 'warning',
    done: 'success',
    later: undefined,
  } as const;

  const urgency = computed(() => actionUrgency(props.action, new Date()));
  const variant = computed(() => VARIANTS[urgency.value]);
</script>
