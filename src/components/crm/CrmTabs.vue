<template>
  <div
    class="mt-4 flex flex-col-reverse gap-3 border-b border-slate-200 xl:flex-row xl:items-end xl:justify-between"
  >
    <nav aria-label="CRM sections" class="no-scrollbar -mb-px flex overflow-x-auto">
      <RouterLink
        v-for="item in visibleItems"
        :key="item.routeName"
        :to="{ name: item.routeName }"
        class="group focus-visible:ring-primary flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:px-4"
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
    <div class="xl:w-80 xl:pb-1.5">
      <CrmGlobalSearch />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import CrmGlobalSearch from '@/components/crm/CrmGlobalSearch.vue';
  import { CRM_NAV } from '@/constants/crmNav';
  import { getIcon } from '@/constants/icons';
  import { useAuthStore } from '@/stores/auth.store';

  const route = useRoute();
  const authStore = useAuthStore();

  const visibleItems = computed(() =>
    CRM_NAV.filter((item) => authStore.hasAccess(item.permission, 'view')),
  );

  const isActive = (routeName: string): boolean =>
    route.name === routeName || route.meta.crmTab === routeName;
</script>
