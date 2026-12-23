<template>
  <div class="bg-background flex h-dvh flex-col overflow-hidden lg:flex-row">
    <header
      class="z-30 flex h-14 shrink-0 items-center justify-between bg-slate-900 px-4 text-white shadow-md sm:h-16 lg:hidden"
    >
      <RouterLink
        :to="{ name: 'my-data' }"
        class="focus-visible:ring-primary flex min-w-0 items-center gap-2 rounded-lg text-lg font-bold focus-visible:ring-2 focus-visible:outline-none"
      >
        <img v-if="brand.icon" :src="brand.icon" alt="" class="h-6 w-6 shrink-0" />
        <PieChart v-else class="text-primary h-6 w-6 shrink-0" aria-hidden="true" />
        <span class="truncate">{{ brand.name }}</span>
      </RouterLink>
      <button
        type="button"
        aria-label="Open navigation menu"
        :aria-expanded="isSidebarOpen"
        class="focus-visible:ring-primary rounded-lg p-1.5 hover:bg-slate-800 focus-visible:ring-2 focus-visible:outline-none"
        @click="isSidebarOpen = true"
      >
        <Menu class="h-6 w-6" aria-hidden="true" />
      </button>
    </header>

    <div
      v-if="isSidebarOpen && isMobile"
      role="presentation"
      class="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-sm lg:hidden"
      @click="isSidebarOpen = false"
    />

    <AppSidebar :is-open="isSidebarOpen" :is-mobile="isMobile" @close="isSidebarOpen = false" />

    <DevOverlay v-if="isDev && isDevAdmin" />

    <TouchpointLogModal />
    <TouchpointViewModal />

    <div class="flex min-h-0 min-w-0 flex-1 flex-col transition-all duration-300 lg:ms-72">
      <main
        ref="mainRef"
        class="relative min-h-0 flex-1 overflow-y-auto"
        @scroll.passive="handleMainScroll"
      >
        <slot />
      </main>
      <AppFooter />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { brand } from '@/branding';
  import { Menu, PieChart } from 'lucide-vue-next';
  import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import DevOverlay from '@/components/admin/DevOverlay.vue';
  import TouchpointLogModal from '@/components/crm/touchpoints/TouchpointLogModal.vue';
  import TouchpointViewModal from '@/components/crm/touchpoints/TouchpointViewModal.vue';
  import AppFooter from '@/components/shared/layout/AppFooter.vue';
  import AppSidebar from '@/components/shared/layout/AppSidebar.vue';
  import { IS_SCROLLED_KEY } from '@/components/shared/layout/layoutKeys';
  import { useAuthStore } from '@/stores/auth.store';

  const route = useRoute();
  const authStore = useAuthStore();

  const isDev = import.meta.env.DEV;
  // In a dev build, any admin gets the dev tools (reseed, provision debug accounts).
  const isDevAdmin = computed(() => authStore.isAdmin);

  const isSidebarOpen = ref(false);
  const isMobile = ref(false);
  const isScrolled = ref(false);
  const mainRef = ref<HTMLElement | null>(null);

  provide(IS_SCROLLED_KEY, isScrolled);

  let mediaQueryList: MediaQueryList | null = null;

  const updateViewport = (): void => {
    if (!mediaQueryList) return;
    isMobile.value = !mediaQueryList.matches;
    if (!isMobile.value) {
      isSidebarOpen.value = false;
    }
  };

  const handleMainScroll = (): void => {
    if (!mainRef.value) return;
    isScrolled.value = mainRef.value.scrollTop > 10;
  };

  watch(
    () => route.fullPath,
    () => {
      isSidebarOpen.value = false;
      isScrolled.value = false;
      mainRef.value?.scrollTo({ top: 0, behavior: 'smooth' });
    },
  );

  onMounted(() => {
    mediaQueryList = window.matchMedia('(min-width: 1024px)');
    updateViewport();
    mediaQueryList.addEventListener('change', updateViewport);
  });

  onBeforeUnmount(() => {
    mediaQueryList?.removeEventListener('change', updateViewport);
  });
</script>
