<template>
  <div
    class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
  >
    <span
      v-for="row in rows"
      :key="row.kind"
      class="inline-flex items-center gap-2"
      role="img"
      :aria-label="`${row.heading}: ${row.name}`"
      :title="`${row.heading}: ${row.name}`"
    >
      <span class="text-slate-600">{{ row.label }}</span>
      <span class="inline-flex gap-1" aria-hidden="true">
        <span
          v-for="step in MAX_LEVEL"
          :key="step"
          class="h-2 w-2 rounded-full"
          :class="row.value !== undefined && step <= row.value ? row.filled : 'bg-slate-200'"
        />
      </span>
      <span class="font-semibold text-slate-800 tabular-nums" aria-hidden="true">
        {{ row.value ?? '–' }}/{{ MAX_LEVEL }}
      </span>
    </span>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import type { LevelKind } from '@/types';
  import { levelLabel } from '@/utils/levels';

  const props = defineProps<{ relationship?: number; importance?: number }>();

  const MAX_LEVEL = 5;
  const configLists = useConfigListsStore();

  const LEVELS: Record<
    LevelKind,
    {
      label: string;
      heading: string;
      filled: string;
      list: 'relationshipLevels' | 'importanceLevels';
    }
  > = {
    relationship: {
      label: 'Relationship',
      heading: 'Level of relationship',
      filled: 'bg-emerald-500',
      list: 'relationshipLevels',
    },
    importance: {
      label: 'Importance',
      heading: 'Level of importance',
      filled: 'bg-indigo-500',
      list: 'importanceLevels',
    },
  };

  const rows = computed(() =>
    (['relationship', 'importance'] as const).map((kind) => {
      const value = kind === 'relationship' ? props.relationship : props.importance;
      const level = LEVELS[kind];
      return {
        kind,
        value,
        ...level,
        name: levelLabel(value, configLists.items(level.list, { includeArchived: true })),
      };
    }),
  );
</script>
