<template>
  <div class="space-y-6">
    <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <AppStatCard
        color="blue"
        title="People"
        :value="insights.kpis.value.activePeople"
        :subtitle="`${insights.kpis.value.activeRelationships} contacted recently`"
      />
      <AppStatCard
        color="indigo"
        title="Touchpoints"
        :value="insights.kpis.value.touchpoints"
        :subtitle="insights.periodLabel.value"
      />
      <AppStatCard
        color="purple"
        title="Introductions"
        :value="insights.kpis.value.introductions"
        :subtitle="insights.periodLabel.value"
      />
      <AppStatCard
        :color="insights.kpis.value.goingCold ? 'amber' : 'gray'"
        title="Going Cold"
        :value="insights.kpis.value.goingCold"
        subtitle="Past their contact window"
      />
    </div>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <MyRelationshipsPanel />
      <AppCard
        title="Most Engaged Organisations"
        :description="`Touchpoints ${insights.periodLabel.value}.`"
      >
        <HorizontalBars
          :items="organisationBars"
          label="Most engaged organisations"
          color="#6366f1"
          empty-text="No touchpoints in this period."
        />
      </AppCard>
      <AppCard
        title="Most Engaged People"
        :description="`Touchpoints ${insights.periodLabel.value}.`"
      >
        <HorizontalBars
          :items="peopleBars"
          label="Most engaged people"
          color="#06b6d4"
          empty-text="No touchpoints in this period."
        />
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import MyRelationshipsPanel from '@/components/crm/MyRelationshipsPanel.vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { useCrmStore } from '@/stores/crm.store';

  const props = defineProps<{ insights: CrmInsights }>();

  const { personLookup, orgIndex } = storeToRefs(useCrmStore());

  const organisationBars = computed<BarItem[]>(() =>
    props.insights.engaged.value.organisations.map((entry) => ({
      id: entry.id,
      label: orgIndex.value.byId.get(entry.id)?.name ?? 'Unknown',
      value: entry.touchpoints,
      to: { name: 'organisation-detail', params: { organisationId: entry.id } },
    })),
  );
  const peopleBars = computed<BarItem[]>(() =>
    props.insights.engaged.value.people.map((entry) => ({
      id: entry.id,
      label: personLookup.value.get(entry.id)?.fullName ?? 'Unknown',
      value: entry.touchpoints,
      to: { name: 'crm-person', params: { personId: entry.id } },
    })),
  );
</script>
