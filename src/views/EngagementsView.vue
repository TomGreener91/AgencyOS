<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Client Engagements"
        description="Track meetings, calls, workshops, and follow-up actions."
      >
        <template #actions>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Engagement Log">
      <p class="text-sm text-slate-600">
        Chronological client engagement feed and logging form will be ported here in Phase 2.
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
