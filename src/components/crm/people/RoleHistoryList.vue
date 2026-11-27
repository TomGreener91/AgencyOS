<template>
  <p v-if="entries.length === 0" class="muted">No earlier roles recorded.</p>
  <ol v-else class="relative space-y-3 border-s border-slate-200 ps-5">
    <li v-for="(entry, index) in entries" :key="index" class="relative">
      <span
        class="absolute -start-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full bg-slate-300"
        aria-hidden="true"
      />
      <p class="font-semibold text-slate-900">{{ entry.jobTitle || 'Role not recorded' }}</p>
      <p class="text-sm text-slate-600">
        {{ pathOf(entry.clientId, orgIndex) || 'Unknown organisation' }}
      </p>
      <p class="text-xs text-slate-500">Until {{ formatDate(entry.until) }}</p>
    </li>
  </ol>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { useCrmStore } from '@/stores/crm.store';
  import type { RoleHistoryEntry } from '@/types';
  import { formatDate } from '@/utils/format';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ roleHistory: RoleHistoryEntry[] }>();
  const { orgIndex } = storeToRefs(useCrmStore());

  const entries = computed(() =>
    [...props.roleHistory].sort((a, b) => b.until.localeCompare(a.until)),
  );
</script>
