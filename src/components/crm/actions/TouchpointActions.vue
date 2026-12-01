<template>
  <ul v-if="actions.length" class="flex flex-wrap gap-1.5" aria-label="Actions">
    <li v-for="action in actions" :key="action.id" class="max-w-full">
      <ActionChip :action="action" :can-complete="canComplete" />
    </li>
  </ul>
</template>

<script setup lang="ts">
  import ActionChip from '@/components/crm/actions/ActionChip.vue';
  import type { ActionItem } from '@/types';

  withDefaults(defineProps<{ actions: ActionItem[]; canComplete?: boolean }>(), {
    canComplete: true,
  });
</script>
