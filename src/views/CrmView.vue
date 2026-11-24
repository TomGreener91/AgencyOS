<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM &amp; Clients"
        description="Manage agency client accounts, sectors, and ownership."
      >
        <template #actions>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Client Directory">
      <p class="text-sm text-slate-600">
        Client search, status filtering, and accessible client creation modals will be ported here
        in Phase 2.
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
