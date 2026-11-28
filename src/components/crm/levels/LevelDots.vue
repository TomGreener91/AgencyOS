<template>
  <span
    class="inline-flex items-center gap-1.5 text-xs"
    :title="`${heading}: ${name}`"
    :aria-label="`${heading}: ${name}`"
    role="img"
  >
    <span v-if="showLabel" class="text-slate-500">{{ short }}</span>
    <span class="inline-flex gap-0.5" aria-hidden="true">
      <span
        v-for="step in 5"
        :key="step"
        class="h-1.5 w-3 rounded-full"
        :class="value !== undefined && step <= value ? filled : 'bg-slate-200'"
      />
    </span>
    <span v-if="showName" class="font-medium text-slate-700">{{ name }}</span>
  </span>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import type { LevelKind } from '@/types';
  import { levelLabel } from '@/utils/levels';

  const props = withDefaults(
    defineProps<{ kind: LevelKind; value?: number; showLabel?: boolean; showName?: boolean }>(),
    { value: undefined, showLabel: true, showName: false },
  );

  const configLists = useConfigListsStore();
  const heading = computed(() =>
    props.kind === 'relationship' ? 'Level of relationship' : 'Level of importance',
  );
  const short = computed(() => (props.kind === 'relationship' ? 'Rel.' : 'Imp.'));
  const filled = computed(() =>
    props.kind === 'relationship' ? 'bg-emerald-500' : 'bg-indigo-500',
  );
  const name = computed(() =>
    levelLabel(
      props.value,
      configLists.items(props.kind === 'relationship' ? 'relationshipLevels' : 'importanceLevels', {
        includeArchived: true,
      }),
    ),
  );
</script>
