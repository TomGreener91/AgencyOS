<template>
  <div class="space-y-6">
    <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <AppStatCard
        color="indigo"
        title="Being Pursued"
        :value="insights.pipeline.value.openCount"
        subtitle="Lead, Quoting or With Client"
      />
      <AppStatCard
        color="blue"
        title="Pipeline Value"
        :value="formatCurrency(insights.pipeline.value.openValue, { compact: true })"
        subtitle="Estimated value being pursued"
      />
      <AppStatCard
        color="amber"
        title="Value Influenced"
        :value="formatCurrency(insights.kpis.value.valueInfluenced, { compact: true })"
        :subtitle="`Projects influenced ${insights.periodLabel.value}`"
      />
      <AppStatCard
        :color="insights.pipeline.value.singleThreaded ? 'red' : 'gray'"
        title="Single-threaded"
        :value="insights.pipeline.value.singleThreaded"
        subtitle="One relationship or none"
      />
    </div>

    <div class="grid grid-cols-1 gap-6">
      <AppCard title="Top Organisations">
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
          empty-text="No organisations with figures yet."
        />
      </AppCard>
    </div>

    <AppCard
      title="Influenced Projects"
      description="Where our relationships came before our involvement."
      no-padding
      class="overflow-hidden"
    >
      <PipelineTable
        :projects="influencedPage.items"
        empty-text="No influenced projects within these filters."
      />
      <AppPagination
        v-if="influencedPage.totalPages > 1"
        class="border-t border-slate-100 px-6 py-3"
        :page="influencedPage"
        label="Influenced project pages"
        noun="projects"
        @change="setInfluencedPage"
      />
    </AppCard>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import PipelineTable from '@/components/crm/pipeline/PipelineTable.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { DETAIL_PAGE_SIZE, usePagination } from '@/composables/usePagination';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { formatCurrency } from '@/utils/format';
  import { levelLabel } from '@/utils/levels';

  const props = defineProps<{ insights: CrmInsights }>();

  const ORG_METRIC_OPTIONS: AppSelectOption[] = [
    { value: 'revenue', label: 'By revenue' },
    { value: 'pipeline', label: 'By open pipeline' },
    { value: 'people', label: 'By people' },
    { value: 'importance', label: 'By importance' },
  ];
  const ORG_DEPTH_OPTIONS: AppSelectOption[] = [
    { value: '0', label: 'Top level' },
    { value: '1', label: 'Second level' },
    { value: '2', label: 'Third level' },
  ];

  const configLists = useConfigListsStore();
  const { orgIndex } = storeToRefs(useCrmStore());
  const orgMetric = ref<'revenue' | 'pipeline' | 'people' | 'importance'>('revenue');
  const orgDepth = ref(0);

  const { page: influencedPage, setPage: setInfluencedPage } = usePagination(
    props.insights.influencedProjects,
    { pageSize: DETAIL_PAGE_SIZE.projects },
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
