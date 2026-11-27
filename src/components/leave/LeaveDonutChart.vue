<template>
  <AppCard no-padding class="flex h-48 w-full flex-col justify-center p-4 md:w-80">
    <div class="flex items-center gap-4">
      <div role="img" :aria-label="chartAriaLabel" class="relative h-36 w-36 shrink-0">
        <Doughnut :data="chartData" :options="chartOptions" />
        <div
          class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
          aria-hidden="true"
        >
          <span class="text-lg font-bold text-slate-900">{{ allowance }}h</span>
          <span class="text-[11px] font-medium text-slate-600">{{ selectedYear }}</span>
        </div>
      </div>

      <div class="min-w-0 flex-1 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="flex items-center gap-1.5 text-slate-600">
            <span class="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />
            <span>Taken</span>
          </span>
          <span class="font-bold text-slate-900">{{ takenHours }}h</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="flex items-center gap-1.5 text-slate-600">
            <span class="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />
            <span>Pending</span>
          </span>
          <span class="font-bold text-slate-900">{{ pendingHours }}h</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="flex items-center gap-1.5 text-slate-600">
            <span class="h-2.5 w-2.5 rounded-full bg-slate-200" aria-hidden="true" />
            <span>Remaining</span>
          </span>
          <span class="font-bold text-slate-900">{{ remainingHours }}h</span>
        </div>
      </div>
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

  const props = defineProps<{
    allowance: number;
    takenHours: number;
    pendingHours: number;
    remainingHours: number;
    selectedYear: number;
  }>();

  ChartJS.register(ArcElement, Tooltip, Legend);

  const chartAriaLabel = computed(
    () =>
      `Annual leave breakdown for ${props.selectedYear}: ${props.takenHours} hours taken, ${props.pendingHours} hours pending, ${props.remainingHours} hours remaining out of ${props.allowance} hours total allowance.`,
  );

  const hasAnyValues = computed(
    () => props.takenHours > 0 || props.pendingHours > 0 || props.remainingHours > 0,
  );

  const chartData = computed<ChartData<'doughnut'>>(() => {
    if (!hasAnyValues.value) {
      return {
        labels: ['No Allowance'],
        datasets: [
          {
            data: [1],
            backgroundColor: ['#e2e8f0'],
            borderWidth: 0,
          },
        ],
      };
    }

    return {
      labels: ['Taken', 'Pending', 'Remaining'],
      datasets: [
        {
          data: [props.takenHours, props.pendingHours, props.remainingHours],
          backgroundColor: ['#2563eb', '#f59e0b', '#e2e8f0'],
          borderWidth: 0,
          hoverOffset: 3,
        },
      ],
    };
  });

  const chartOptions = computed<ChartOptions<'doughnut'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        enabled: hasAnyValues.value,
        callbacks: {
          label: (ctx) => `${ctx.label}: ${ctx.parsed}h`,
        },
      },
    },
  }));
</script>
