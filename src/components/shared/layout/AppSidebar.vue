<template>
  <aside
    :inert="isMobile && !isOpen ? true : undefined"
    aria-label="Primary sidebar"
    class="fixed inset-y-0 start-0 z-40 flex w-72 flex-col bg-slate-900 text-white shadow-xl transition-transform duration-300 ease-in-out lg:translate-x-0 lg:rtl:translate-x-0"
    :class="isOpen ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full'"
  >
    <div class="flex shrink-0 items-center justify-between border-b border-slate-800 p-6">
      <RouterLink
        :to="{ name: 'my-data' }"
        class="focus-visible:ring-primary flex items-center gap-2.5 rounded-lg text-xl font-bold tracking-tight text-white focus-visible:ring-2 focus-visible:outline-none"
        @click="handleNavigate"
      >
        <img v-if="brand.icon" :src="brand.icon" alt="" class="h-8 w-8" />
        <span
          v-else
          class="bg-primary flex h-8 w-8 items-center justify-center rounded-lg"
          aria-hidden="true"
        >
          <PieChart class="h-5 w-5 text-white" />
        </span>
        <span>{{ brand.name }}</span>
      </RouterLink>

      <button
        type="button"
        aria-label="Close navigation menu"
        class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:ring-2 focus-visible:outline-none lg:hidden"
        @click="emit('close')"
      >
        <X class="h-5 w-5" aria-hidden="true" />
      </button>
    </div>

    <div v-if="canLogTouchpoint" class="px-3 pt-6">
      <button
        type="button"
        class="group focus-visible:ring-primary flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:outline-none"
        @click="openTouchpointLog"
      >
        <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
        <span>Log Touchpoint</span>
      </button>
    </div>

    <nav aria-label="Primary navigation" class="flex-1 space-y-1 overflow-y-auto px-3 py-6">
      <RouterLink
        v-for="item in menuItems"
        :key="item.routeName"
        :to="{ name: item.routeName }"
        :aria-current="isItemActive(item) ? 'page' : undefined"
        class="focus-visible:ring-primary flex w-full items-center rounded-lg px-4 py-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
        :class="
          isItemActive(item)
            ? 'bg-primary text-white shadow-sm'
            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
        "
        @click="handleNavigate"
      >
        <component :is="item.icon" class="me-3 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{{ item.label }}</span>
        <span
          v-if="item.pageId === 'crm' && reminderCount"
          class="ms-auto rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white"
          :title="`${reminderCount} CRM item${reminderCount === 1 ? '' : 's'} need your attention`"
        >
          {{ reminderCount }}
          <span class="sr-only">CRM items need your attention</span>
        </span>
      </RouterLink>
    </nav>

    <div class="shrink-0 border-t border-slate-800 p-4">
      <div v-if="currentUser" class="mb-4 flex items-center gap-3 px-3">
        <div
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-600 bg-slate-700 text-xs font-bold text-white"
          aria-hidden="true"
        >
          {{ userInitials }}
        </div>
        <div class="min-w-0">
          <div class="truncate text-sm font-medium text-white">{{ currentUser.fullName }}</div>
          <div class="truncate text-xs text-slate-300">{{ currentUser.jobTitle }}</div>
        </div>
      </div>

      <button
        type="button"
        :disabled="signingOut"
        class="focus-visible:ring-primary flex w-full items-center rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
        @click="handleLogout"
      >
        <LogOut class="me-3 h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{{ signingOut ? 'Signing Out...' : 'Sign Out' }}</span>
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
  import { brand } from '@/branding';
  import {
    Briefcase,
    Calendar,
    LayoutDashboard,
    LogOut,
    MessageSquarePlus,
    Monitor,
    PieChart,
    Plane,
    Shield,
    User,
    Users,
    X,
  } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onBeforeUnmount, ref, watch, type Component } from 'vue';
  import { RouterLink, useRoute, useRouter } from 'vue-router';
  import { useCrmReminders } from '@/composables/useCrmReminders';
  import type { FeatureKey } from '@/constants/features';
  import { useAuthStore } from '@/stores/auth.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { useToastStore } from '@/stores/toast.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { PermissionId } from '@/types';
  import { resolveDefaultCrmRoute } from '@/utils/landingRoute';
  import { logger } from '@/utils/logger';

  interface SidebarMenuItem {
    routeName: string;
    label: string;
    icon: Component;
    pageId: PermissionId;
    feature?: FeatureKey;
  }

  const props = defineProps<{
    isOpen: boolean;
    isMobile: boolean;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const route = useRoute();
  const router = useRouter();
  const authStore = useAuthStore();
  const featuresStore = useFeaturesStore();
  const toastStore = useToastStore();
  const { currentUser } = storeToRefs(authStore);
  const signingOut = ref(false);

  const touchpointLog = useTouchpointLogStore();
  const { count: reminderCount } = useCrmReminders();
  const canLogTouchpoint = computed(
    () => featuresStore.isEnabled('pages.crm') && authStore.hasAccess('crm', 'log_activity'),
  );
  const openTouchpointLog = (): void => {
    touchpointLog.open();
    handleNavigate();
  };

  const ALL_MENU_ITEMS: SidebarMenuItem[] = [
    { routeName: 'my-data', label: 'My Data', icon: User, pageId: 'my_data' },
    {
      routeName: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      pageId: 'dashboard',
      feature: 'pages.dashboard',
    },
    { routeName: 'crm', label: 'CRM', icon: Users, pageId: 'crm', feature: 'pages.crm' },
    {
      routeName: 'hardware',
      label: 'Hardware',
      icon: Monitor,
      pageId: 'hardware',
      feature: 'pages.hardware',
    },
    {
      routeName: 'projects',
      label: 'Projects',
      icon: Briefcase,
      pageId: 'projects',
      feature: 'pages.projects',
    },
    {
      routeName: 'resources',
      label: 'Resourcing',
      icon: Calendar,
      pageId: 'resources',
      feature: 'pages.resources',
    },
    { routeName: 'leave', label: 'Leave', icon: Plane, pageId: 'leave', feature: 'pages.leave' },
    { routeName: 'admin', label: 'Admin', icon: Shield, pageId: 'admin' },
  ];

  const menuItems = computed(() =>
    ALL_MENU_ITEMS.filter((item) => {
      if (item.feature && !featuresStore.isEnabled(item.feature)) return false;
      if (item.pageId === 'crm' && !resolveDefaultCrmRoute(featuresStore.isEnabled)) return false;
      if (item.pageId === 'my_data') return true;
      return authStore.hasAccess(item.pageId, 'view');
    }),
  );

  const userInitials = computed(() => {
    const name = currentUser.value?.fullName?.trim();
    if (!name) return 'U';
    return name.slice(0, 2).toUpperCase();
  });

  const isItemActive = (item: SidebarMenuItem): boolean => {
    if (route.meta.navKey && route.meta.navKey === item.pageId) return true;
    return route.name === item.routeName;
  };

  const handleNavigate = (): void => {
    if (props.isMobile) {
      emit('close');
    }
  };

  const handleLogout = async (): Promise<void> => {
    signingOut.value = true;
    try {
      await authStore.logout();
      await router.push({ name: 'login' });
    } catch (err: unknown) {
      logger.error('Failed to sign out:', err);
      toastStore.error('Unable to sign out. Please try again.');
    } finally {
      signingOut.value = false;
    }
  };

  const handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && props.isMobile && props.isOpen) {
      emit('close');
    }
  };

  watch(
    () => props.isOpen && props.isMobile,
    (active) => {
      if (active) {
        window.addEventListener('keydown', handleKeydown);
      } else {
        window.removeEventListener('keydown', handleKeydown);
      }
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleKeydown);
  });
</script>
