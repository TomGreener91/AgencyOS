<template>
  <div class="space-y-6">
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <AppCard
        title="Relationship Levels"
        :description="`How many people sit at each level of relationship, and how many moved ${insights.periodLabel.value}.`"
      >
        <HorizontalBars
          :items="spreadBars"
          label="People per level of relationship"
          empty-text="Nobody rated yet."
        />
        <dl class="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm">
          <div class="flex items-center gap-2">
            <TrendingUp class="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <dt class="text-slate-600">Moved up</dt>
            <dd class="ms-auto font-semibold text-slate-900 tabular-nums">
              {{ insights.movement.value.up }}
            </dd>
          </div>
          <div class="flex items-center gap-2">
            <TrendingDown class="h-4 w-4 text-red-600" aria-hidden="true" />
            <dt class="text-slate-600">Moved down</dt>
            <dd class="ms-auto font-semibold text-slate-900 tabular-nums">
              {{ insights.movement.value.down }}
            </dd>
          </div>
        </dl>
      </AppCard>

      <AppCard
        title="Influence Map"
        description="Importance against relationship; click a dot to open the person."
      >
        <InfluenceMap :points="insights.points.value" />
      </AppCard>
    </div>

    <RelationshipCoverCard
      :people="insights.coverPeople.value"
      :organisations="insights.coverOrganisations.value"
    />
  </div>
</template>

<script setup lang="ts">
  import { TrendingDown, TrendingUp } from 'lucide-vue-next';
  import { computed } from 'vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import InfluenceMap from '@/components/crm/insights/InfluenceMap.vue';
  import RelationshipCoverCard from '@/components/crm/insights/RelationshipCoverCard.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';

  const props = defineProps<{ insights: CrmInsights }>();

  const { relationshipLabel } = useStakeholderLabels();
  const spreadBars = computed<BarItem[]>(() => {
    const spread = props.insights.spread.value;
    return [
      ...spread.levels
        .map((count, level) => ({
          id: String(level),
          label: relationshipLabel(level),
          value: count,
        }))
        .reverse(),
      ...(spread.unset ? [{ id: 'unset', label: 'Not rated', value: spread.unset }] : []),
    ];
  });
</script>
