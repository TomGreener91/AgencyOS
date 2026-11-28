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

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <AppCard title="Lead vs Pursuit" description="Projects being pursued, by lead type.">
        <HorizontalBars :items="leadTypeBars" label="Projects by lead type" color="#6366f1" />
      </AppCard>

      <AppCard title="Top Organisations">
        <template #action>
          <div class="flex gap-2">
            <select
              v-model="orgMetric"
              aria-label="Rank organisations by"
              class="input-base w-auto py-1.5 text-xs"
            >
              <option value="revenue">By revenue</option>
              <option value="pipeline">By open pipeline</option>
              <option value="people">By people</option>
              <option value="importance">By importance</option>
            </select>
            <select
              v-model.number="orgDepth"
              aria-label="Organisation level"
              class="input-base w-auto py-1.5 text-xs"
            >
              <option :value="0">Top level</option>
              <option :value="1">Second level</option>
              <option :value="2">Third level</option>
            </select>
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
        :projects="insights.influencedProjects.value"
        empty-text="No influenced projects within these filters."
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
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { formatCurrency } from '@/utils/format';
  import { levelLabel } from '@/utils/levels';

  const props = defineProps<{ insights: CrmInsights }>();

  const configLists = useConfigListsStore();
  const { orgIndex } = storeToRefs(useCrmStore());
  const orgMetric = ref<'revenue' | 'pipeline' | 'people' | 'importance'>('revenue');
  const orgDepth = ref(0);

  const leadTypeBars = computed<BarItem[]>(() => {
    const types = configLists.lookup('leadTypes');
    return props.insights.pipeline.value.byLeadType.map((row) => ({
      id: row.leadTypeId,
      label:
        row.leadTypeId === 'none' ? 'Not marked' : (types.get(row.leadTypeId)?.name ?? 'Unknown'),
      value: row.count,
      note: row.value ? `· ${formatCurrency(row.value, { compact: true })}` : undefined,
    }));
  });
  const topOrgBars = computed<BarItem[]>(() =>
    props.insights.topOrgs(orgMetric.value, orgDepth.value).map((entry) => ({
      id: entry.clientId,
      label: orgIndex.value.byId.get(entry.clientId)?.name ?? 'Unknown',
      value: entry.value,
      to: { name: 'client-detail', params: { clientId: entry.clientId } },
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
