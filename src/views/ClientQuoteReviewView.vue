<template>
  <main class="bg-bg-base min-h-screen p-4 md:p-8">
    <div class="mx-auto max-w-4xl space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <RouterLink :to="{ name: 'projects' }" class="btn-secondary">
          <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          <span>Back to Projects</span>
        </RouterLink>
        <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
      </div>

      <AppCard title="Client Quote Review" :description="`Review workspace for quote ${quoteId}`">
        <p class="text-sm text-slate-600">
          Client-facing quote breakdown (showing uplifted client rates rather than internal cost
          rates) and atomic approval workflow for quote ID
          <code class="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">{{
            quoteId
          }}</code>
          will be ported in Phase 2.
        </p>
      </AppCard>
    </div>
  </main>
</template>

<script setup lang="ts">
  import { ArrowLeft } from 'lucide-vue-next';
  import { computed } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';

  const route = useRoute();
  const quoteId = computed(() => String(route.params.quoteId ?? ''));
</script>
