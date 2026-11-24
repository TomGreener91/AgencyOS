<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Leave Management"
        description="Request time off, inspect balances, and review team approvals."
      >
        <template #actions>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Leave &amp; Absences">
      <p class="text-sm text-slate-600">
        Scoped leave views, self-approval protection, allowance tracking, and manager approval
        workflows will be ported here in Phase 2.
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
