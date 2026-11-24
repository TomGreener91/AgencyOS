<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Administration"
        description="Configure teams, staff profiles, roles, offices, sectors, and RBAC permissions."
      >
        <template #actions>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Agency Configuration">
      <p class="text-sm text-slate-600">
        Modularized admin tabs with granular permission checks and confirmation dialogs will be
        ported here in Phase 2.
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
