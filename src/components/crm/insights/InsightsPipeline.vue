<template>
  <div class="space-y-6">
    <div v-if="showAnyKpi" class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <AppStatCard
        v-if="features.isEnabled('crm.insights.pipeline.openMetric')"
        color="indigo"
        title="Open"
        :value="insights.pipeline.value.openCount"
        subtitle="Lead, Quoting or With Client now"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.pipeline.pipelineValueMetric')"
        color="blue"
        title="Pipeline Value"
        :value="formatCurrency(insights.pipeline.value.openValue, { compact: true })"
        subtitle="Estimated budget of open projects"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.pipeline.wonMetric')"
        color="green"
        title="Won"
        :value="formatCurrency(insights.outcomes.value.wonValue, { compact: true })"
        :subtitle="`${insights.outcomes.value.wonCount} ${insights.outcomes.value.wonCount === 1 ? 'project' : 'projects'} · ${insights.periodLabel.value}`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.pipeline.winRateMetric')"
        color="emerald"
        title="Win Rate"
        :value="winRate"
        :subtitle="
          insights.outcomes.value.winRate === null
            ? 'Nothing won or lost this period'
            : `${insights.outcomes.value.wonCount} won · ${insights.outcomes.value.lostCount} lost`
        "
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.pipeline.newOpportunitiesMetric')"
        color="cyan"
        title="New Opportunities"
        :value="insights.outcomes.value.newCount"
        :subtitle="`${formatCurrency(insights.outcomes.value.newValue, { compact: true })} estimated · created ${insights.periodLabel.value}`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.pipeline.singleThreadedMetric')"
        :color="insights.pipeline.value.singleThreaded ? 'red' : 'gray'"
        title="Single-threaded"
        :value="insights.pipeline.value.singleThreaded"
        subtitle="Open through one person or none"
      />
    </div>

    <div v-if="showBottomRow" class="grid grid-cols-1 gap-6" :class="bottomRowClass">
      <AppCard
        v-if="features.isEnabled('crm.insights.pipeline.topOrganisations')"
        title="Top Organisations"
        :description="metricDescription(orgMetric)"
      >
        <template #action>
          <div class="flex gap-2">
            <AppSelect
              :model-value="orgMetric"
              aria-label="Rank organisations by"
              select-class="min-h-[34px] text-xs"
              :options="ORG_METRIC_OPTIONS"
              @update:model-value="
                (v) => (orgMetric = v as 'revenue' | 'pipeline' | 'people' | 'importance')
              "
            />
            <AppSelect
              :model-value="String(orgDepth)"
              aria-label="Organisation level"
              select-class="min-h-[34px] text-xs"
              :options="ORG_DEPTH_OPTIONS"
              @update:model-value="(v) => (orgDepth = Number(v))"
            />
          </div>
        </template>
        <HorizontalBars
          :items="topOrgBars"
          label="Top organisations"
          :format="orgFormat"
          color="#6366f1"
          empty-text="No organisations with figures for this period."
        />
      </AppCard>
      <AppCard
        v-if="features.isEnabled('crm.insights.pipeline.topPeople')"
        title="Top People"
        :description="`The people our projects came through. ${metricDescription(personMetric)}`"
      >
        <template #action>
          <AppSelect
            :model-value="personMetric"
            aria-label="Rank people by"
            select-class="min-h-[34px] text-xs"
            :options="PERSON_METRIC_OPTIONS"
            @update:model-value="(v) => (personMetric = v as 'revenue' | 'pipeline')"
          />
        </template>
        <HorizontalBars
          :items="topPeopleBars"
          label="Top people"
          :format="(value) => formatCurrency(value, { compact: value >= 100000 })"
          color="#10b981"
          empty-text="No projects linked to people for this period."
        />
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { formatCurrency } from '@/utils/format';
  import { levelLabel } from '@/utils/levels';

  const props = defineProps<{ insights: CrmInsights }>();
  const features = useFeaturesStore();

  const showAnyKpi = computed(
    () =>
      features.isEnabled('crm.insights.pipeline.openMetric') ||
      features.isEnabled('crm.insights.pipeline.pipelineValueMetric') ||
      features.isEnabled('crm.insights.pipeline.wonMetric') ||
      features.isEnabled('crm.insights.pipeline.winRateMetric') ||
      features.isEnabled('crm.insights.pipeline.newOpportunitiesMetric') ||
      features.isEnabled('crm.insights.pipeline.singleThreadedMetric'),
  );
  const showBottomRow = computed(
    () =>
      features.isEnabled('crm.insights.pipeline.topOrganisations') ||
      features.isEnabled('crm.insights.pipeline.topPeople'),
  );
  const bottomRowClass = computed(() =>
    features.isEnabled('crm.insights.pipeline.topOrganisations') &&
    features.isEnabled('crm.insights.pipeline.topPeople')
      ? 'xl:grid-cols-2'
      : 'xl:grid-cols-1',
  );

  const ORG_METRIC_OPTIONS: AppSelectOption[] = [
    { value: 'revenue', label: 'By won value' },
    { value: 'pipeline', label: 'By open pipeline' },
    { value: 'people', label: 'By people' },
    { value: 'importance', label: 'By importance' },
  ];
  const PERSON_METRIC_OPTIONS: AppSelectOption[] = [
    { value: 'revenue', label: 'By won value' },
    { value: 'pipeline', label: 'By open pipeline' },
  ];
  const ORG_DEPTH_OPTIONS: AppSelectOption[] = [
    { value: '0', label: 'Top level' },
    { value: '1', label: 'Second level' },
    { value: '2', label: 'Third level' },
  ];

  const configLists = useConfigListsStore();
  const { orgIndex, personLookup } = storeToRefs(useCrmStore());
  const orgMetric = ref<'revenue' | 'pipeline' | 'people' | 'importance'>('revenue');
  const orgDepth = ref(0);
  const personMetric = ref<'revenue' | 'pipeline'>('revenue');

  /** Says whether a ranking covers the selected period or is a snapshot of now. */
  const metricDescription = (metric: 'revenue' | 'pipeline' | 'people' | 'importance'): string =>
    metric === 'revenue'
      ? `Value won ${props.insights.periodLabel.value}.`
      : metric === 'pipeline'
        ? 'Open pipeline now.'
        : 'As they stand now.';

  const winRate = computed(() => {
    const rate = props.insights.outcomes.value.winRate;
    return rate === null ? '—' : `${Math.round(rate * 100)}%`;
  });
  const topPeopleBars = computed<BarItem[]>(() =>
    props.insights.topPeopleBy(personMetric.value).map((entry) => ({
      id: entry.personId,
      label: personLookup.value.get(entry.personId)?.fullName ?? 'Unknown',
      value: entry.value,
      to: { name: 'crm-person', params: { personId: entry.personId } },
    })),
  );

  const topOrgBars = computed<BarItem[]>(() =>
    props.insights.topOrgs(orgMetric.value, orgDepth.value).map((entry) => ({
      id: entry.organisationId,
      label: orgIndex.value.byId.get(entry.organisationId)?.name ?? 'Unknown',
      value: entry.value,
      to: { name: 'organisation-detail', params: { organisationId: entry.organisationId } },
    })),
  );
  const orgFormat = (value: number): string => {
    if (orgMetric.value === 'revenue' || orgMetric.value === 'pipeline') {
      return formatCurrency(value, { compact: value >= 100000 });
    }
    if (orgMetric.value === 'importance') {
      return levelLabel(value, configLists.items('importanceLevels', { includeArchived: true }));
    }
    return String(value);
  };
</script>
