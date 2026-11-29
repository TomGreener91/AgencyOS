<template>
  <ul v-if="items.length" class="flex flex-wrap gap-1.5" aria-label="Actions">
    <li v-for="action in items" :key="action.id" class="max-w-full">
      <ActionChip :action="action" :can-complete="canComplete" />
    </li>
  </ul>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import ActionChip from '@/components/crm/actions/ActionChip.vue';
  import { useCrmStore } from '@/stores/crm.store';

  const props = withDefaults(defineProps<{ touchpointId: string; canComplete?: boolean }>(), {
    canComplete: true,
  });

  const { actionsByTouchpoint } = storeToRefs(useCrmStore());

  const items = computed(() => actionsByTouchpoint.value.get(props.touchpointId) ?? []);
</script>
