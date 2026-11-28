<template>
  <AppCard title="Levels" :description="description">
    <div class="grid gap-4 sm:grid-cols-2">
      <div v-for="kind in KINDS" :key="kind" class="space-y-2">
        <LevelSelect
          v-if="editable"
          :model-value="valueOf(kind)"
          :kind="kind"
          :label="kind === 'relationship' ? 'Level of relationship' : 'Level of importance'"
          required
          @update:model-value="(v) => v !== undefined && emit('change', kind, v)"
        />
        <template v-else>
          <p class="label-base">
            {{ kind === 'relationship' ? 'Level of relationship' : 'Level of importance' }}
          </p>
          <LevelDots :kind="kind" :value="valueOf(kind)" :show-label="false" show-name />
        </template>
      </div>
    </div>

    <div class="mt-5 border-t border-slate-100 pt-4">
      <h3 class="label-base">Recent changes</h3>
      <p v-if="recent.length === 0" class="text-sm text-slate-500 italic">No changes yet.</p>
      <ul v-else class="space-y-1.5 text-sm text-slate-700">
        <li v-for="entry in recent" :key="entry.id" class="flex flex-wrap gap-x-1.5">
          <span class="font-medium">{{
            entry.level === 'relationship' ? 'Relationship' : 'Importance'
          }}</span>
          <span>{{ describe(entry) }}</span>
          <span class="text-xs text-slate-500">
            · {{ formatDate(entry.changedAt.slice(0, 10)) }} by
            {{ staffName(entry.changedBy) ?? 'someone' }}
          </span>
        </li>
      </ul>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import LevelSelect from '@/components/crm/levels/LevelSelect.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import type { LevelHistoryEntry, LevelKind, LevelSubject } from '@/types';
  import { formatDate } from '@/utils/format';

  const props = withDefaults(
    defineProps<{
      subjectType: LevelSubject;
      subjectId: string;
      relationshipLevel?: number;
      importanceLevel?: number;
      editable?: boolean;
    }>(),
    { relationshipLevel: undefined, importanceLevel: undefined, editable: false },
  );
  const emit = defineEmits<{ change: [kind: LevelKind, value: number] }>();

  const KINDS: LevelKind[] = ['relationship', 'importance'];
  const { levelHistory } = storeToRefs(useCrmStore());
  const { staffName, relationshipLabel, importanceLabel } = useStakeholderLabels();

  const description = computed(() =>
    props.subjectType === 'stakeholder'
      ? 'How well we know them, and how much they matter to us.'
      : 'How well we know this organisation, and how much it matters to us.',
  );
  const valueOf = (kind: LevelKind): number | undefined =>
    kind === 'relationship' ? props.relationshipLevel : props.importanceLevel;
  const recent = computed(() =>
    levelHistory.value
      .filter((h) => h.subjectType === props.subjectType && h.subjectId === props.subjectId)
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt))
      .slice(0, 5),
  );
  const describe = (entry: LevelHistoryEntry): string => {
    const label = entry.level === 'relationship' ? relationshipLabel : importanceLabel;
    return entry.from === undefined
      ? `set to ${label(entry.to)}`
      : `${label(entry.from)} → ${label(entry.to)}`;
  };
</script>
