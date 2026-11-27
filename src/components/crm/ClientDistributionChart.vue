<template>
  <AppCard title="Project Distribution">
    <div
      v-if="slices.length === 0"
      class="flex h-56 items-center justify-center text-sm font-medium text-slate-600"
    >
      No data to display.
    </div>

    <div v-else class="space-y-4">
      <div role="img" :aria-label="chartAriaLabel" class="mx-auto h-48 w-full max-w-[240px]">
        <Doughnut :data="chartData" :options="chartOptions" />
      </div>

      <ul class="grid grid-cols-2 gap-2 text-xs">
        <li
          v-for="slice in slices"
          :key="slice.label"
          class="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5"
        >
          <span class="flex items-center gap-1.5 font-medium text-slate-700">
            <span
              class="h-2.5 w-2.5 rounded-full"
              :style="{ backgroundColor: slice.color }"
              aria-hidden="true"
            />
            <span>{{ slice.label }}</span>
          </span>
          <span class="font-bold text-slate-900">{{ slice.value }}</span>
        </li>
      </ul>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import {
    ArcElement,
    Chart as ChartJS,
    Legend,
    Tooltip,
    type ChartData,
    type ChartOptions,
  } from 'chart.js';
  import { computed } from 'vue';
  import { Doughnut } from 'vue-chartjs';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import type { DistributionSlice } from '@/composables/useClientDetail';

  const props = defineProps<{
    slices: DistributionSlice[];
  }>();

  ChartJS.register(ArcElement, Tooltip, Legend);

  const chartAriaLabel = computed(() => {
    const summary = props.slices.map((s) => `${s.label}: ${s.value}`).join(', ');
    return `Client project distribution: ${summary}.`;
  });

  const chartData = computed<ChartData<'doughnut'>>(() => ({
    labels: props.slices.map((s) => s.label),
    datasets: [
      {
        data: props.slices.map((s) => s.value),
        backgroundColor: props.slices.map((s) => s.color),
        borderWidth: 2,
        borderColor: '#ffffff',
      },
    ],
  }));

  const chartOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: {
        display: false,
      },
    },
  };
</script>
