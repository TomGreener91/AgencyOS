<template>
  <AppLoadingScreen v-if="!routeReady" full-page message="Initialising AgencyOS..." />

  <div
    v-else-if="capturedError"
    class="bg-bg-base flex min-h-screen items-center justify-center p-4"
  >
    <AppCard class="w-full max-w-md border-t-4 border-t-red-500 text-center shadow-xl">
      <div
        class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50"
        aria-hidden="true"
      >
        <AlertTriangle class="h-7 w-7 text-red-600" />
      </div>
      <h1 class="mb-2 text-xl font-bold text-slate-900">Something went wrong</h1>
      <p class="mb-6 text-sm text-slate-600">{{ capturedError }}</p>
      <div class="flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" class="btn-primary" @click="recoverToHome">Return to My Data</button>
        <button type="button" class="btn-secondary" @click="reloadApp">Reload App</button>
      </div>
    </AppCard>
  </div>

  <RouterView v-else-if="route.meta.standalone" />

  <AppShell v-else>
    <RouterView />
  </AppShell>

  <AppToastContainer />
</template>

<script setup lang="ts">
  import { AlertTriangle } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onErrorCaptured, onMounted, ref, watch } from 'vue';
  import { RouterView, useRoute, useRouter } from 'vue-router';
  import AppShell from '@/components/shared/layout/AppShell.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppToastContainer from '@/components/shared/ui/AppToastContainer.vue';
  import { useAuthStore } from '@/stores/auth.store';
  import { logger } from '@/utils/logger';

  const route = useRoute();
  const router = useRouter();
  const authStore = useAuthStore();
  const { authReady } = storeToRefs(authStore);

  // Until the first navigation resolves the route has no matches; rendering the shell then would
  // load data for a signed-out visitor before the guard redirects them to the login page.
  const routeReady = computed(() => authReady.value && route.matched.length > 0);

  const capturedError = ref<string | null>(null);

  const recoverToHome = (): void => {
    capturedError.value = null;
    void router.push({ name: 'my-data' });
  };

  const reloadApp = (): void => {
    window.location.reload();
  };

  watch(
    () => route.fullPath,
    () => {
      capturedError.value = null;
    },
  );

  onMounted(() => {
    void authStore.initAuth();
  });

  onErrorCaptured((err) => {
    logger.error('Unhandled view error:', err);
    capturedError.value =
      err instanceof Error
        ? err.message
        : 'An unexpected error occurred while rendering this view.';
    return false;
  });
</script>
