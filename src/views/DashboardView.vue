<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Agency Dashboard"
        description="Executive overview, revenue forecasts, pipeline, and utilization analytics."
      >
        <template #actions>
          <AppBadge variant="info">Phase 3 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Analytics &amp; Reporting">
      <p class="text-sm text-slate-600">
        The Chart.js dashboard tabs (Overview, Financials, Pipeline, Productivity, Weekly Report,
        and Yearly Report) with RBAC gating and corrected capacity calculations will be ported in
        Phase 3.
      </p>
    </AppCard>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
</script>
