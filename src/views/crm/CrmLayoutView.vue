<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader title="CRM" description="Relationships, organisations and opportunities.">
        <template #actions>
          <CrmGlobalSearch />
        </template>
      </AppPageHeader>

      <nav aria-label="CRM sections" class="mt-4 flex flex-wrap gap-1 border-b border-slate-200">
        <RouterLink
          v-for="item in visibleItems"
          :key="item.routeName"
          :to="{ name: item.routeName }"
          class="group focus-visible:ring-primary flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          :class="
            isActive(item.routeName)
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          "
          :aria-current="isActive(item.routeName) ? 'page' : undefined"
        >
          <component :is="getIcon(item.icon)" class="motion-icon-pop h-4 w-4" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
    </template>

    <RouterView />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { RouterLink, RouterView, useRoute } from 'vue-router';
  import CrmGlobalSearch from '@/components/crm/CrmGlobalSearch.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import { CRM_NAV } from '@/constants/crmNav';
  import { getIcon } from '@/constants/icons';
  import { useAuthStore } from '@/stores/auth.store';

  const route = useRoute();
  const authStore = useAuthStore();

  const visibleItems = computed(() =>
    CRM_NAV.filter((item) => authStore.hasAccess(item.permission, 'view')),
  );

  const isActive = (routeName: string): boolean =>
    route.matched.some((record) => record.name === routeName || record.meta.crmTab === routeName);
</script>
