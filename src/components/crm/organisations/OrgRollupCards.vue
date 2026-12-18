<template>
  <div v-if="showAnyMetric" class="@container">
    <div class="grid grid-cols-1 gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
      <AppStatCard
        v-if="features.isEnabled('crm.organisations.revenueMetric')"
        color="blue"
        :title="`Revenue (${periodLabel})`"
        :value="formatCurrency(rollup.revenue)"
        :subtitle="`Approved · all time ${formatCurrency(rollup.revenueAllTime)}`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.organisations.openPipelineMetric')"
        color="indigo"
        title="Open Pipeline"
        :value="formatCurrency(rollup.pipelineValue)"
        :subtitle="`${rollup.openPipelineCount} open`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.organisations.peopleMetric')"
        color="purple"
        title="People"
        :value="rollup.peopleCount"
        :subtitle="`${rollup.mainContactIds.length} main contact${rollup.mainContactIds.length === 1 ? '' : 's'}`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.organisations.coverageMetric')"
        color="cyan"
        title="Coverage"
        :value="rollup.coverage ? `${rollup.coverage.covered} of ${rollup.coverage.total}` : '—'"
        subtitle="Sub-units with a contact"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.organisations.touchpointsMetric')"
        color="green"
        :title="`Touchpoints (${periodLabel})`"
        :value="countsLoaded ? rollup.touchpointsInPeriod : '—'"
        :subtitle="`Last: ${formatRelativeDays(rollup.lastTouchedAt, now)}`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.organisations.overdueActionsMetric')"
        :color="rollup.overdueNextSteps ? 'red' : 'gray'"
        title="Overdue Next Steps"
        :value="countsLoaded ? rollup.overdueNextSteps : '—'"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { useFeaturesStore } from '@/stores/features.store';
  import { formatCurrency, formatRelativeDays } from '@/utils/format';
  import type { OrgRollup } from '@/utils/orgRollups';

  withDefaults(
    defineProps<{
      rollup: OrgRollup;
      periodLabel: string;
      /** False until the server activity counts arrive, which then show as a dash. */
      countsLoaded?: boolean;
    }>(),
    { countsLoaded: true },
  );
  const features = useFeaturesStore();
  const showAnyMetric = computed(
    () =>
      features.isEnabled('crm.organisations.revenueMetric') ||
      features.isEnabled('crm.organisations.openPipelineMetric') ||
      features.isEnabled('crm.organisations.peopleMetric') ||
      features.isEnabled('crm.organisations.coverageMetric') ||
      features.isEnabled('crm.organisations.touchpointsMetric') ||
      features.isEnabled('crm.organisations.overdueActionsMetric'),
  );
  const now = new Date();
</script>
