<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Projects"
        description="Track leads, active quotes, delivery budgets, and project status."
      >
        <template #actions>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Project Portfolio">
      <p class="text-sm text-slate-600">
        Filterable project cards, approved budget rollups, and project creation modal will be ported
        here in Phase 2.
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
