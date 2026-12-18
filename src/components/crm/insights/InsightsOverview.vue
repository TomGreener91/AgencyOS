<template>
  <div class="space-y-6">
    <div v-if="showAnyKpi" class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <AppStatCard
        v-if="features.isEnabled('crm.insights.overview.peopleMetric')"
        color="blue"
        title="People"
        :value="insights.kpis.value.activePeople"
        :subtitle="`${insights.kpis.value.activeRelationships} contacted recently`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.overview.touchpointsMetric')"
        color="indigo"
        title="Touchpoints"
        :value="insights.kpis.value.touchpoints"
        :subtitle="insights.periodLabel.value"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.overview.introductionsMetric')"
        color="purple"
        title="Introductions"
        :value="insights.kpis.value.introductions"
        :subtitle="insights.periodLabel.value"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.overview.goingColdMetric')"
        :color="insights.kpis.value.goingCold ? 'amber' : 'gray'"
        title="Going Cold"
        :value="insights.kpis.value.goingCold"
        subtitle="Past their contact window"
      />
    </div>

    <div v-if="bottomCardCount > 0" class="grid grid-cols-1 gap-6" :class="bottomGridClass">
      <MyRelationshipsPanel v-if="features.isEnabled('crm.insights.overview.myRelationships')" />
      <AppCard
        v-if="features.isEnabled('crm.insights.overview.mostEngaged')"
        title="Most Engaged"
        :description="`Touchpoints ${insights.periodLabel.value}.`"
      >
        <template #action>
          <AppSegmented v-model="engagedKind" :options="ENGAGED_OPTIONS" label="Most engaged" />
        </template>
        <HorizontalBars
          :items="engagedKind === 'people' ? peopleBars : organisationBars"
          :label="engagedKind === 'people' ? 'Most engaged people' : 'Most engaged organisations'"
          :color="engagedKind === 'people' ? '#06b6d4' : '#6366f1'"
          empty-text="No touchpoints in this period."
        />
      </AppCard>
      <AppCard
        v-if="features.isEnabled('crm.insights.overview.topConverters')"
        title="Top Converters"
        :description="`People we won the most work through ${insights.periodLabel.value}.`"
      >
        <template #action>
          <AppSegmented
            v-model="converterMeasure"
            :options="CONVERTER_OPTIONS"
            label="Rank converters by"
          />
        </template>
        <HorizontalBars
          :items="converterBars"
          label="Top converters"
          color="#10b981"
          :format="converterFormat"
          empty-text="No won projects linked to people in this period."
        />
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import MyRelationshipsPanel from '@/components/crm/MyRelationshipsPanel.vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppSegmented from '@/components/shared/ui/AppSegmented.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { useCrmStore } from '@/stores/crm.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { formatCurrency } from '@/utils/format';

  const props = defineProps<{ insights: CrmInsights }>();
  const features = useFeaturesStore();

  const showAnyKpi = computed(
    () =>
      features.isEnabled('crm.insights.overview.peopleMetric') ||
      features.isEnabled('crm.insights.overview.touchpointsMetric') ||
      features.isEnabled('crm.insights.overview.introductionsMetric') ||
      features.isEnabled('crm.insights.overview.goingColdMetric'),
  );
  const bottomCardCount = computed(
    () =>
      Number(features.isEnabled('crm.insights.overview.myRelationships')) +
      Number(features.isEnabled('crm.insights.overview.mostEngaged')) +
      Number(features.isEnabled('crm.insights.overview.topConverters')),
  );
  const bottomGridClass = computed(() =>
    bottomCardCount.value === 1
      ? 'xl:grid-cols-1'
      : bottomCardCount.value === 2
        ? 'xl:grid-cols-2'
        : 'xl:grid-cols-3',
  );

  const ENGAGED_OPTIONS = [
    { value: 'organisations', label: 'Organisations' },
    { value: 'people', label: 'People' },
  ] as const;
  const CONVERTER_OPTIONS = [
    { value: 'value', label: 'Revenue' },
    { value: 'count', label: 'Projects' },
  ] as const;

  const { personLookup, orgIndex } = storeToRefs(useCrmStore());
  const engagedKind = ref<'organisations' | 'people'>('organisations');
  const converterMeasure = ref<'value' | 'count'>('value');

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
  const converterBars = computed<BarItem[]>(() =>
    props.insights.convertersBy(converterMeasure.value).map((entry) => ({
      id: entry.personId,
      label: personLookup.value.get(entry.personId)?.fullName ?? 'Unknown',
      value: entry.value,
      to: { name: 'crm-person', params: { personId: entry.personId } },
    })),
  );
  const converterFormat = (value: number): string =>
    converterMeasure.value === 'value'
      ? formatCurrency(value, { compact: value >= 100000 })
      : `${value} ${value === 1 ? 'project' : 'projects'}`;
</script>
