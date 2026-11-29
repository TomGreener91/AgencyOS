<template>
  <div class="space-y-6">
    <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <AppStatCard
        color="blue"
        title="People"
        :value="insights.kpis.value.activeStakeholders"
        :subtitle="`${insights.kpis.value.activeRelationships} contacted recently`"
      />
      <AppStatCard
        color="indigo"
        title="Projects Identified"
        :value="insights.kpis.value.projectsIdentified"
        :subtitle="`${insights.kpis.value.projectsInfluenced} influenced by us`"
      />
      <AppStatCard
        color="purple"
        title="Introductions"
        :value="insights.kpis.value.introductions"
        :subtitle="insights.periodLabel.value"
      />
      <AppStatCard
        color="green"
        title="Next Steps On Time"
        :value="completion"
        :subtitle="
          insights.kpis.value.nextStepCompletion === null
            ? 'None due this period'
            : 'Done by their due date'
        "
      />
    </div>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <MyRelationshipsPanel />
      <AppCard
        :title="`Overdue Actions (${insights.overdue.value.length})`"
        no-padding
        class="overflow-hidden xl:col-span-2"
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
  import MyRelationshipsPanel from '@/components/crm/MyRelationshipsPanel.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { CrmInsights } from '@/composables/useCrmInsights';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ insights: CrmInsights }>();

  const touchpointLog = useTouchpointLogStore();
  const { staffName } = useStakeholderLabels();
  const completion = computed(() => {
    const value = props.insights.kpis.value.nextStepCompletion;
    return value === null ? '—' : `${Math.round(value * 100)}%`;
  });
</script>
