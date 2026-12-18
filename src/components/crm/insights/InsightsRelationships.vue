<template>
  <div class="space-y-6">
    <div v-if="showTopRow" class="grid grid-cols-1 gap-6" :class="topRowClass">
      <AppCard
        v-if="features.isEnabled('crm.insights.relationships.levels')"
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
        v-if="features.isEnabled('crm.insights.relationships.influenceMap')"
        title="Influence Map"
        description="Importance against relationship; click a dot to open the person."
      >
        <InfluenceMap :points="insights.points.value" />
      </AppCard>
    </div>

    <RelationshipCoverCard
      v-if="features.isEnabled('crm.insights.relationships.cover')"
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
  import { useFeaturesStore } from '@/stores/features.store';

  const props = defineProps<{ insights: CrmInsights }>();
  const features = useFeaturesStore();
  const showTopRow = computed(
    () =>
      features.isEnabled('crm.insights.relationships.levels') ||
      features.isEnabled('crm.insights.relationships.influenceMap'),
  );
  const topRowClass = computed(() =>
    features.isEnabled('crm.insights.relationships.levels') &&
    features.isEnabled('crm.insights.relationships.influenceMap')
      ? 'xl:grid-cols-2'
      : 'xl:grid-cols-1',
  );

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
