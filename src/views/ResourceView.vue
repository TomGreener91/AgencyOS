<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Resource Schedule"
        description="Team capacity planning, bookings, and leave overlap timeline."
      >
        <template #actions>
          <AppBadge variant="info">Phase 3 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Resource Timeline">
      <p class="text-sm text-slate-600">
        The interactive resource timeline with keyboard-accessible drag/resize, DST-safe calendar
        math, and role-gated financial indicators will be ported in Phase 3.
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
