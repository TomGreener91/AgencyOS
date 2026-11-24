<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Client Details"
        :description="`Account overview and engagement history for client ${clientId}.`"
      >
        <template #actions>
          <RouterLink :to="{ name: 'crm' }" class="btn-secondary">Back to CRM</RouterLink>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Client Workspace">
      <p class="text-sm text-slate-600">
        Contacts, client projects, KPIs, and engagement logging for client ID
        <code class="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">{{
          clientId
        }}</code>
        will be ported in Phase 2.
      </p>
    </AppCard>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';

  const route = useRoute();
  const clientId = computed(() => String(route.params.clientId ?? ''));
</script>
