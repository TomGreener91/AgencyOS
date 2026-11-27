<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <AppStatCard
      title="Revenue (approved)"
      :value="formatCurrency(rollup.revenue, { compact: rollup.revenue >= 100000 })"
      :icon="PoundSterling"
      color="emerald"
      variant="horizontal"
    />
    <AppStatCard
      title="Open pipeline"
      :value="formatCurrency(rollup.pipelineValue, { compact: rollup.pipelineValue >= 100000 })"
      :subtitle="`${rollup.openOpportunityCount} open · ${rollup.influencedCount} influenced`"
      :icon="Target"
      color="indigo"
      variant="horizontal"
    />
    <AppStatCard
      title="People"
      :value="rollup.peopleCount"
      :subtitle="`${rollup.mainContactIds.length} main contact${rollup.mainContactIds.length === 1 ? '' : 's'}`"
      :icon="Users"
      color="blue"
      variant="horizontal"
    />
    <AppStatCard
      title="Coverage"
      :value="rollup.coverage ? `${rollup.coverage.covered}/${rollup.coverage.total}` : '—'"
      subtitle="Sub-units with a contact"
      :icon="Network"
      color="purple"
      variant="horizontal"
    />
    <AppStatCard
      title="Touchpoints this period"
      :value="rollup.touchpointsInPeriod"
      :subtitle="`Last touched: ${formatRelativeDays(rollup.lastTouchedAt, now)}`"
      :icon="MessageSquare"
      color="cyan"
      variant="horizontal"
    />
    <AppStatCard
      title="Overdue next steps"
      :value="rollup.overdueNextSteps"
      :icon="AlarmClock"
      :color="rollup.overdueNextSteps ? 'red' : 'gray'"
      variant="horizontal"
    />
    <AppCard class="col-span-2">
      <p class="mb-2 text-sm font-medium text-slate-600">People by tier</p>
      <div class="flex flex-wrap gap-1.5">
        <span v-for="entry in tierEntries" :key="entry.key" class="tag-chip" :class="entry.classes">
          {{ entry.label }} · {{ entry.count }}
        </span>
        <span v-if="tierEntries.length === 0" class="muted">No people yet.</span>
      </div>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
  import {
    AlarmClock,
    MessageSquare,
    Network,
    PoundSterling,
    Target,
    Users,
  } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useSettingsStore } from '@/stores/settings.store';
  import { formatCurrency, formatRelativeDays } from '@/utils/format';
  import type { OrgRollup } from '@/utils/orgRollups';

  const props = defineProps<{ rollup: OrgRollup }>();
  const { scoringModel } = storeToRefs(useSettingsStore());
  const now = new Date();

  const tierEntries = computed(() => {
    const tiers = new Map(
      (scoringModel.value?.dimensions ?? []).flatMap((d) =>
        d.kind === 'composite' ? d.tiers.map((t) => [t.id, t] as const) : [],
      ),
    );
    return Object.entries(props.rollup.peopleByTier).map(([key, count]) => {
      const tier = tiers.get(key);
      const styles = UI_COLOR_MAP[tier?.color ?? 'gray'];
      return { key, count, label: tier?.name ?? 'Unscored', classes: [styles.bg, styles.text] };
    });
  });
</script>
