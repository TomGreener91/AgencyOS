<template>
  <div class="space-y-6">
    <div v-if="showAnyKpi" class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <AppStatCard
        v-if="features.isEnabled('crm.insights.actions.openMetric')"
        color="blue"
        title="Open Actions"
        :value="insights.actions.value.open"
        subtitle="Not yet done"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.actions.overdueMetric')"
        :color="insights.overdueTotal.value ? 'red' : 'gray'"
        title="Overdue"
        :value="insights.overdueTotal.value"
        subtitle="Open and past their due date"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.actions.dueSoonMetric')"
        color="amber"
        title="Due in 7 Days"
        :value="insights.actions.value.dueSoon"
        subtitle="Open, due today or this week"
      />
      <AppStatCard
        v-if="features.isEnabled('crm.insights.actions.doneOnTimeMetric')"
        color="green"
        title="Done On Time"
        :value="onTime"
        :subtitle="
          insights.actions.value.onTimeRate === null
            ? 'None due this period'
            : `Of ${insights.actions.value.dueInPeriod} due ${insights.periodLabel.value}`
        "
      />
    </div>

    <div
      v-if="
        features.isEnabled('crm.insights.actions.byOwner') ||
        features.isEnabled('crm.insights.actions.overdueTable')
      "
      class="grid grid-cols-1 gap-6 xl:grid-cols-3"
    >
      <AppCard
        v-if="features.isEnabled('crm.insights.actions.byOwner')"
        title="Open by Owner"
        description="Open actions, with those overdue."
        :class="!features.isEnabled('crm.insights.actions.overdueTable') ? 'xl:col-span-3' : ''"
      >
        <HorizontalBars
          :items="ownerBars"
          label="Open actions by owner"
          empty-text="No open actions."
        />
      </AppCard>
      <AppCard
        v-if="features.isEnabled('crm.insights.actions.overdueTable')"
        :title="`Overdue Actions (${insights.overdueTotal.value})`"
        no-padding
        class="overflow-hidden"
        :class="
          features.isEnabled('crm.insights.actions.byOwner') ? 'xl:col-span-2' : 'xl:col-span-3'
        "
      >
        <template #action>
          <RouterLink
            :to="{ name: 'crm-actions', query: { mine: '0', status: 'overdue' } }"
            class="crumb-link text-sm font-semibold"
          >
            Open in Actions
          </RouterLink>
        </template>
        <div class="overflow-x-auto">
          <table class="w-full text-start text-sm">
            <thead
              class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
            >
              <tr>
                <th scope="col" class="px-6 py-3.5 text-start">Action</th>
                <th scope="col" class="px-6 py-3.5 text-start">From</th>
                <th scope="col" class="px-6 py-3.5 text-start">Owner</th>
                <th scope="col" class="px-6 py-3.5 text-end">Due</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="insights.overdue.value.length === 0">
                <td colspan="4" class="p-8 text-center text-sm text-slate-600">
                  Nothing overdue — nice.
                </td>
              </tr>
              <tr v-for="item in insights.overdue.value" :key="item.id" class="hover:bg-slate-50">
                <td class="px-6 py-3 font-semibold text-slate-900">{{ item.text }}</td>
                <td class="px-6 py-3">
                  <button
                    v-if="item.touchpointId"
                    type="button"
                    class="crumb-link text-start text-slate-700"
                    @click="touchpointLog.openView(item.touchpointId)"
                  >
                    {{ item.sourceLabel }}
                  </button>
                  <span v-else class="text-slate-700">{{ item.sourceLabel }}</span>
                </td>
                <td class="px-6 py-3 text-slate-700">{{ staffName(item.ownerId) ?? '—' }}</td>
                <td class="px-6 py-3 text-end font-semibold text-red-700">
                  {{ formatDate(item.dueDate) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useFeaturesStore } from '@/stores/features.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ insights: CrmInsights }>();

  const features = useFeaturesStore();
  const touchpointLog = useTouchpointLogStore();
  const { staffName } = usePersonLabels();

  const showAnyKpi = computed(
    () =>
      features.isEnabled('crm.insights.actions.openMetric') ||
      features.isEnabled('crm.insights.actions.overdueMetric') ||
      features.isEnabled('crm.insights.actions.dueSoonMetric') ||
      features.isEnabled('crm.insights.actions.doneOnTimeMetric'),
  );

  const onTime = computed(() => {
    const value = props.insights.actions.value.onTimeRate;
    return value === null ? '—' : `${Math.round(value * 100)}%`;
  });
  const ownerBars = computed<BarItem[]>(() =>
    props.insights.actions.value.byOwner.map((o) => ({
      id: o.ownerId,
      label: staffName(o.ownerId) ?? 'Unassigned',
      value: o.open,
      ...(o.overdue ? { note: `· ${o.overdue} overdue` } : {}),
    })),
  );
</script>
