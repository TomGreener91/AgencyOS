<template>
  <span class="inline-flex items-center gap-1.5 text-xs text-slate-600" :title="title">
    <span
      class="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-100"
      :style="{ opacity: Math.max(0.15, ratio) }"
      aria-hidden="true"
    />
    <span>{{ label }}</span>
    <span class="sr-only">{{ inactive ? '(past contact window)' : '' }}</span>
  </span>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { Stakeholder } from '@/types';
  import { contactWindowDays, isInactive, recencyRatio } from '@/utils/cadence';
  import { formatRelativeDays } from '@/utils/format';

  const props = defineProps<{ stakeholder: Stakeholder }>();
  const { crm } = storeToRefs(useSettingsStore());
  const now = new Date();

  const ratio = computed(() => recencyRatio(props.stakeholder, crm.value, now));
  const inactive = computed(() => isInactive(props.stakeholder, crm.value, now));
  const label = computed(() => formatRelativeDays(props.stakeholder.lastTouchpointAt, now));
  const title = computed(
    () => `Contact window: ${contactWindowDays(props.stakeholder, crm.value)} days`,
  );
</script>
