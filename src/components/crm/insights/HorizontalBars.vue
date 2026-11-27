<template>
  <div>
    <p v-if="items.length === 0" class="py-4 text-center text-sm text-slate-500 italic">
      {{ emptyText }}
    </p>
    <ul v-else class="space-y-2.5" :aria-label="label">
      <li v-for="item in items" :key="item.id" class="group">
        <div class="mb-1 flex items-baseline justify-between gap-3 text-sm">
          <component
            :is="item.to ? RouterLink : 'span'"
            v-bind="item.to ? { to: item.to } : {}"
            class="min-w-0 truncate font-medium text-slate-800"
            :class="item.to ? 'crumb-link' : ''"
          >
            {{ item.label }}
          </component>
          <span class="shrink-0 font-semibold text-slate-900 tabular-nums">
            {{ format(item.value) }}
            <span v-if="item.note" class="text-xs font-normal text-slate-500">{{ item.note }}</span>
          </span>
        </div>
        <div class="h-3 w-full rounded-e bg-slate-100" aria-hidden="true">
          <div
            class="h-3 rounded-e transition-[width] duration-300 ease-out motion-reduce:transition-none"
            :style="{ width: `${widthOf(item.value)}%`, backgroundColor: color }"
            :title="`${item.label}: ${format(item.value)}`"
          />
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import type { BarItem } from '@/components/crm/insights/types';

  const props = withDefaults(
    defineProps<{
      items: BarItem[];
      label: string;
      color?: string;
      format?: (value: number) => string;
      emptyText?: string;
    }>(),
    {
      color: '#3b82f6',
      format: (value: number) => String(value),
      emptyText: 'Nothing to show for this period.',
    },
  );

  const max = computed(() => Math.max(1, ...props.items.map((i) => i.value)));
  const widthOf = (value: number): number =>
    value <= 0 ? 0 : Math.max(2, (value / max.value) * 100);
</script>
