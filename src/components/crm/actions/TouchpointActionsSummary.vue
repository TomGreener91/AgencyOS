<template>
  <p
    v-if="actions.length"
    class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"
    :title="actions.map((a) => a.text).join(', ')"
  >
    <ListChecks class="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
    <span>{{ doneCount }}/{{ actions.length }} actions done</span>
    <span v-if="overdueCount" class="font-semibold text-red-700">· {{ overdueCount }} overdue</span>
  </p>
</template>

<script setup lang="ts">
  import { ListChecks } from 'lucide-vue-next';
  import { computed } from 'vue';
  import type { ActionItem } from '@/types';
  import { actionUrgency } from '@/utils/actionFilters';

  const props = defineProps<{ actions: ActionItem[] }>();

  const doneCount = computed(() => props.actions.filter((a) => a.completedAt).length);
  const overdueCount = computed(() => {
    const now = new Date();
    return props.actions.filter((a) => actionUrgency(a, now) === 'overdue').length;
  });
</script>
