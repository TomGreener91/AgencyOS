<template>
  <div
    v-if="sessionError"
    class="bg-background flex min-h-screen items-center justify-center p-4"
    role="alert"
  >
    <AppCard class="w-full max-w-md border-t-4 border-t-amber-500 text-center shadow-xl">
      <div
        class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50"
        aria-hidden="true"
      >
        <ServerCrash class="h-7 w-7 text-amber-600" />
      </div>
      <h1 class="mb-2 text-xl font-bold text-slate-900">{{ brand.name }} isn't answering</h1>
      <p class="mb-1 text-sm text-slate-600">{{ sessionError }}</p>
      <p class="mb-6 text-sm text-slate-500">
        It may still be starting up. You're still signed in, so try again in a moment.
      </p>
      <div class="flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" class="btn-primary" :disabled="isLoading" @click="retry">
          <RefreshCw
            class="h-4 w-4"
            :class="{ 'motion-safe:animate-spin': isLoading }"
            aria-hidden="true"
          />
          <span>{{ isLoading ? 'Trying again…' : 'Retry' }}</span>
        </button>
        <button type="button" class="btn-secondary" :disabled="isLoading" @click="signOut">
          Sign Out
        </button>
      </div>
    </AppCard>
  </div>

  <AppLoadingScreen v-else-if="!routeReady" full-page :message="`Initialising ${brand.name}...`" />

  <div
    v-else-if="capturedError"
    class="bg-background flex min-h-screen items-center justify-center p-4"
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
  import { brand } from '@/branding';
  import { AlertTriangle, RefreshCw, ServerCrash } from 'lucide-vue-next';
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
  const { authReady, sessionError, isLoading } = storeToRefs(authStore);

  // A failed session leaves the guard on the sign-in page; once the staff member loads, that page
  // mounts again and sends them on to their saved target.
  const retry = (): void => {
    void authStore.retrySession();
  };

  const signOut = (): void => {
    void authStore.logout();
  };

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
