<template>
  <div
    class="mt-4 flex flex-col-reverse gap-3 border-b border-slate-200 xl:flex-row xl:items-end xl:justify-between"
  >
    <nav aria-label="CRM sections" class="no-scrollbar -mb-px hidden overflow-x-auto md:flex">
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

    <div class="flex items-center gap-2 pb-3 md:pb-0 xl:w-80 xl:pb-1.5">
      <nav ref="menuRoot" aria-label="CRM sections" class="relative shrink-0 md:hidden">
        <button
          type="button"
          class="btn-secondary"
          :aria-expanded="menuOpen"
          :aria-controls="menuId"
          @click="menuOpen = !menuOpen"
        >
          <component
            :is="current ? getIcon(current.icon) : Menu"
            class="text-primary h-4 w-4"
            aria-hidden="true"
          />
          <span>{{ current?.label ?? 'Sections' }}</span>
          <ChevronDown
            class="h-4 w-4 text-slate-500 motion-safe:transition-transform"
            :class="menuOpen ? 'rotate-180' : ''"
            aria-hidden="true"
          />
        </button>
        <ul
          v-if="menuOpen"
          :id="menuId"
          class="absolute start-0 top-full z-40 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        >
          <li v-for="item in visibleItems" :key="item.routeName">
            <RouterLink
              :to="{ name: item.routeName }"
              class="focus-visible:ring-primary flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
              :class="
                isActive(item.routeName)
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-700 hover:bg-slate-50'
              "
              :aria-current="isActive(item.routeName) ? 'page' : undefined"
              @click="menuOpen = false"
            >
              <component :is="getIcon(item.icon)" class="h-4 w-4" aria-hidden="true" />
              <span>{{ item.label }}</span>
            </RouterLink>
          </li>
        </ul>
      </nav>
      <CrmGlobalSearch class="min-w-0 flex-1" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ChevronDown, Menu } from 'lucide-vue-next';
  import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import CrmGlobalSearch from '@/components/crm/CrmGlobalSearch.vue';
  import { CRM_NAV } from '@/constants/crmNav';
  import { getIcon } from '@/constants/icons';
  import { useAuthStore } from '@/stores/auth.store';
  import { useFeaturesStore } from '@/stores/features.store';

  const route = useRoute();
  const authStore = useAuthStore();
  const featuresStore = useFeaturesStore();
  const menuId = `crm-sections-${useId()}`;
  const menuOpen = ref(false);
  const menuRoot = ref<HTMLElement | null>(null);

  const visibleItems = computed(() =>
    CRM_NAV.filter(
      (item) =>
        authStore.hasAccess(item.permission, 'view') && featuresStore.isEnabled(item.feature),
    ),
  );

  const isActive = (routeName: string): boolean =>
    route.name === routeName || route.meta.crmTab === routeName;

  const current = computed(() => visibleItems.value.find((item) => isActive(item.routeName)));

  const closeOnOutside = (event: PointerEvent): void => {
    if (menuRoot.value && !menuRoot.value.contains(event.target as Node)) menuOpen.value = false;
  };
  const closeOnEscape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') menuOpen.value = false;
  };
  const detach = (): void => {
    document.removeEventListener('pointerdown', closeOnOutside);
    document.removeEventListener('keydown', closeOnEscape);
  };

  watch(menuOpen, (isOpen) => {
    if (!isOpen) return detach();
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
  });
  watch(
    () => route.name,
    () => {
      menuOpen.value = false;
    },
  );

  onBeforeUnmount(detach);
</script>
