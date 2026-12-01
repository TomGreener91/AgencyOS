<template>
  <div class="space-y-4">
    <AppCard
      title="Rebuild CRM data"
      description="Recalculates last-touched dates, influenced projects, revenue and the fields Insights counts from the source records. Run once after deploying, or to repair."
    >
      <div class="space-y-3">
        <div class="flex flex-wrap items-center gap-3">
          <AppButton variant="primary" size="sm" :disabled="busy" @click="start">
            <RefreshCw class="h-4 w-4" aria-hidden="true" />
            <span>Rebuild</span>
          </AppButton>
          <AppBadge v-if="job" :variant="STATE_VARIANTS[job.state]">{{ job.state }}</AppBadge>
        </div>

        <p v-if="job" class="text-sm text-slate-600" aria-live="polite">{{ progressLabel }}</p>
        <p v-if="job?.state === 'failed' && job.error" class="text-sm text-red-700" role="alert">
          {{ job.error }}
        </p>
      </div>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
  import { RefreshCw } from 'lucide-vue-next';
  import { computed } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useCrmBackfill } from '@/composables/useCrmBackfill';
  import { jobStages, type BackgroundJob } from '@/utils/backgroundJobs';

  const STATE_VARIANTS: Record<BackgroundJob['state'], 'info' | 'success' | 'danger'> = {
    queued: 'info',
    running: 'info',
    done: 'success',
    failed: 'danger',
  };

  const { job, starting, start } = useCrmBackfill();

  const busy = computed(
    () => starting.value || job.value?.state === 'queued' || job.value?.state === 'running',
  );

  const progressLabel = computed(() => {
    const current = job.value;
    if (!current) return '';
    return `Stage ${current.stage + 1} of ${jobStages(current.kind).length} · ${current.processed.toLocaleString()} records`;
  });
</script>
