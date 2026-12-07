<template>
  <div class="@container">
    <div class="grid grid-cols-1 gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
      <AppStatCard
        color="blue"
        :title="`Revenue (${periodLabel})`"
        :value="formatCurrency(rollup.revenue)"
        :subtitle="`Approved · all time ${formatCurrency(rollup.revenueAllTime)}`"
      />
      <AppStatCard
        color="indigo"
        title="Open Pipeline"
        :value="formatCurrency(rollup.pipelineValue)"
        :subtitle="`${rollup.openPipelineCount} being pursued · ${rollup.influencedCount} influenced`"
      />
      <AppStatCard
        color="purple"
        title="People"
        :value="rollup.peopleCount"
        :subtitle="`${rollup.mainContactIds.length} main contact${rollup.mainContactIds.length === 1 ? '' : 's'}`"
      />
      <AppStatCard
        color="cyan"
        title="Coverage"
        :value="rollup.coverage ? `${rollup.coverage.covered} of ${rollup.coverage.total}` : '—'"
        subtitle="Sub-units with a contact"
      />
      <AppStatCard
        color="green"
        :title="`Touchpoints (${periodLabel})`"
        :value="countsLoaded ? rollup.touchpointsInPeriod : '—'"
        :subtitle="`Last: ${formatRelativeDays(rollup.lastTouchedAt, now)}`"
      />
      <AppStatCard
        :color="rollup.overdueNextSteps ? 'red' : 'gray'"
        title="Overdue Next Steps"
        :value="countsLoaded ? rollup.overdueNextSteps : '—'"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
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
  const now = new Date();
</script>
