<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Hardware Inventory"
        description="Track agency equipment, checkout custody, and office locations."
      >
        <template #actions>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Asset Register">
      <p class="text-sm text-slate-600">
        Hardware inventory table, permission-guarded checkout/check-in flows, and archive controls
        will be ported here in Phase 2.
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
