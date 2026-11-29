<template>
  <div class="bg-bg-base flex min-h-screen flex-col md:flex-row">
    <header
      class="sticky top-0 z-30 flex items-center justify-between bg-slate-900 p-4 text-white shadow-md md:hidden"
    >
      <div class="flex items-center gap-2 text-lg font-bold">
        <PieChart class="text-primary h-6 w-6" aria-hidden="true" />
        <span>AgencyOS</span>
      </div>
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
      class="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-sm md:hidden"
      @click="isSidebarOpen = false"
    />

    <AppSidebar :is-open="isSidebarOpen" :is-mobile="isMobile" @close="isSidebarOpen = false" />

    <DevOverlay v-if="isDev && isDevAdmin" />

    <TouchpointLogModal />
    <TouchpointViewModal />

    <main
      ref="mainRef"
      class="h-[calc(100vh-64px)] flex-1 overflow-y-auto p-4 transition-all duration-300 md:ms-64 md:h-screen md:p-8"
      @scroll.passive="handleMainScroll"
    >
      <div class="mx-auto h-full max-w-7xl">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
  import { Menu, PieChart } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import DevOverlay from '@/components/admin/DevOverlay.vue';
  import TouchpointLogModal from '@/components/crm/touchpoints/TouchpointLogModal.vue';
  import TouchpointViewModal from '@/components/crm/touchpoints/TouchpointViewModal.vue';
  import AppSidebar from '@/components/shared/layout/AppSidebar.vue';
  import { IS_SCROLLED_KEY } from '@/components/shared/layout/layoutKeys';
  import { useAuthStore } from '@/stores/auth.store';

  const route = useRoute();
  const authStore = useAuthStore();
  const { currentUser } = storeToRefs(authStore);

  const isDev = import.meta.env.DEV;
  const DEV_ADMIN_EMAILS = ['thomas.greener1991@gmail.com', 'ron@agency.com'];
  const isDevAdmin = computed(() =>
    DEV_ADMIN_EMAILS.includes(currentUser.value?.email?.toLowerCase() ?? ''),
  );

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
    mediaQueryList = window.matchMedia('(min-width: 768px)');
    updateViewport();
    mediaQueryList.addEventListener('change', updateViewport);
  });

  onBeforeUnmount(() => {
    mediaQueryList?.removeEventListener('change', updateViewport);
  });
</script>
