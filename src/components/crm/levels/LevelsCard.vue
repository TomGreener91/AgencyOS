<template>
  <AppCard title="Levels" :description="description" class="@container">
    <div class="grid gap-4 @md:grid-cols-2">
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
  </AppCard>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import LevelSelect from '@/components/crm/levels/LevelSelect.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import type { LevelKind, LevelSubject } from '@/types';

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

  const description = computed(() =>
    props.subjectType === 'stakeholder'
      ? 'How well we know them, and how much they matter to us.'
      : 'How well we know this organisation, and how much it matters to us.',
  );
  const valueOf = (kind: LevelKind): number | undefined =>
    kind === 'relationship' ? props.relationshipLevel : props.importanceLevel;
</script>
