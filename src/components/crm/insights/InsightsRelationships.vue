<template>
  <div class="space-y-6">
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <AppCard
        title="Relationship Levels"
        description="How many people sit at each level of relationship."
      >
        <HorizontalBars
          :items="spreadBars"
          label="People per level of relationship"
          empty-text="Nobody rated yet."
        />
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
      :unowned-people="insights.unownedPeople.value"
      :unowned-organisations="insights.unownedOrganisations.value"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import InfluenceMap from '@/components/crm/insights/InfluenceMap.vue';
  import RelationshipCoverCard from '@/components/crm/insights/RelationshipCoverCard.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { usePersonLabels } from '@/composables/usePersonLabels';

  const props = defineProps<{ insights: CrmInsights }>();

  const { relationshipLabel } = usePersonLabels();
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
