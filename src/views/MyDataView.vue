<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="My Data"
        description="Your weekly schedule, assigned hardware, and upcoming leave."
      >
        <template #actions>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Personal Overview">
      <p class="text-sm text-slate-600">
        Signed in as <strong class="text-slate-900">{{ currentUser?.fullName }}</strong> ({{
          currentUser?.jobTitle
        }}). Scoped allocations, Firebase Storage avatar upload, and personal leave summary will be
        ported here in Phase 2.
      </p>
    </AppCard>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import { useAuthStore } from '@/stores/auth.store';

  const authStore = useAuthStore();
  const { currentUser } = storeToRefs(authStore);
</script>
