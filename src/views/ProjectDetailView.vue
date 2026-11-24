<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Project Details"
        :description="`Quoting, budget tracking, expenses, and workflow for project ${projectId}.`"
      >
        <template #actions>
          <RouterLink :to="{ name: 'projects' }" class="btn-secondary">Back to Projects</RouterLink>
          <AppBadge variant="info">Phase 2 Migration Pending</AppBadge>
        </template>
      </AppPageHeader>
    </template>

    <AppCard title="Project Workspace">
      <p class="text-sm text-slate-600">
        Split project sub-components (briefing, QuoteBuilder, active burn tracking, expenses, and
        closeout) for project ID
        <code class="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">{{
          projectId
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
  const projectId = computed(() => String(route.params.projectId ?? ''));
</script>
