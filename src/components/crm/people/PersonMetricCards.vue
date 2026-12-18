<template>
  <div v-if="showAnyMetric" class="@container">
    <div class="grid grid-cols-1 gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
      <AppStatCard
        v-if="features.isEnabled('crm.people.revenueMetric')"
        color="blue"
        :title="`Revenue (${periodLabel})`"
        :value="formatCurrency(rollup.revenue)"
        :subtitle="`Approved · all time ${formatCurrency(rollup.revenueAllTime)}`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.people.openPipelineMetric')"
        color="indigo"
        title="Open Pipeline"
        :value="formatCurrency(rollup.pipelineValue)"
        :subtitle="`${rollup.openPipelineCount} open`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.people.touchpointsMetric')"
        color="green"
        :title="`Touchpoints (${periodLabel})`"
        :value="touchpointsInPeriod ?? '—'"
        :subtitle="`Last: ${formatRelativeDays(person.lastTouchpointAt, now)}`"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.people.nextCheckInMetric')"
        :color="checkIn.color"
        title="Next Check-in"
        :value="checkIn.value"
        :subtitle="checkIn.subtitle"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.people.nextStepMetric')"
        :color="nextStep.color"
        title="Next Step"
        :value="person.nextStepDueAt ? formatDate(person.nextStepDueAt) : 'None set'"
        :subtitle="nextStep.subtitle"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.people.knownSinceMetric')"
        color="cyan"
        title="Known Since"
        :value="
          person.firstTouchpointAt ? formatDate(person.firstTouchpointAt, { withYear: true }) : '—'
        "
        :subtitle="`First meeting: ${person.firstMeetingAt ? formatDate(person.firstMeetingAt, { withYear: true }) : 'none yet'}`"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { UiColor } from '@/components/shared/ui/uiColors';
  import { useFeaturesStore } from '@/stores/features.store';
  import type { Person } from '@/types';
  import { formatCurrency, formatDate, formatRelativeDays } from '@/utils/format';
  import type { PersonRollup } from '@/utils/personRollups';

  const props = defineProps<{
    person: Person;
    rollup: PersonRollup;
    periodLabel: string;
    /** Undefined until the server count arrives, which then shows as a dash. */
    touchpointsInPeriod?: number;
  }>();
  const features = useFeaturesStore();
  const showAnyMetric = computed(
    () =>
      features.isEnabled('crm.people.revenueMetric') ||
      features.isEnabled('crm.people.openPipelineMetric') ||
      features.isEnabled('crm.people.touchpointsMetric') ||
      features.isEnabled('crm.people.nextCheckInMetric') ||
      features.isEnabled('crm.people.nextStepMetric') ||
      features.isEnabled('crm.people.knownSinceMetric'),
  );
  const now = new Date();

  const dayCount = (days: number): string => `${days} day${days === 1 ? '' : 's'}`;

  const checkIn = computed<{ value: string; subtitle: string; color: UiColor }>(() => {
    const days = props.rollup.checkInInDays;
    const every = `Contact every ${props.rollup.contactWindowDays} days`;
    if (days === undefined)
      return { value: 'Due now', subtitle: `Never contacted · ${every}`, color: 'amber' };
    if (days < 0)
      return { value: 'Overdue', subtitle: `${dayCount(-days)} over · ${every}`, color: 'amber' };
    if (days === 0) return { value: 'Today', subtitle: every, color: 'amber' };
    return { value: `In ${dayCount(days)}`, subtitle: every, color: 'emerald' };
  });

  const nextStep = computed<{ subtitle: string; color: UiColor }>(() => {
    const days = props.rollup.nextStepInDays;
    if (days === undefined) return { subtitle: 'No follow-up planned', color: 'gray' };
    if (days < 0) return { subtitle: `Overdue by ${dayCount(-days)}`, color: 'red' };
    if (days === 0) return { subtitle: 'Due today', color: 'amber' };
    return { subtitle: `Due in ${dayCount(days)}`, color: 'purple' };
  });
</script>
