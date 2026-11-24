<template>
  <div class="flex min-h-[80vh] items-center justify-center p-4">
    <AppCard class="w-full max-w-md border-t-4 border-t-red-500 text-center shadow-xl">
      <div
        class="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-50"
        aria-hidden="true"
      >
        <ShieldAlert class="h-10 w-10 text-red-600 motion-safe:animate-pulse" />
      </div>

      <h1 class="mb-2 text-2xl font-bold text-slate-900">Access Restricted</h1>
      <p class="mb-8 text-sm text-slate-600">
        You do not have the required permissions to view this module. If you believe this is an
        error, please contact your system administrator.
      </p>

      <div class="flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" class="btn-primary px-6 py-3" @click="goHome">
          <Home class="h-4 w-4" aria-hidden="true" />
          <span>Go to My Data</span>
        </button>
        <button type="button" class="btn-secondary px-6 py-3" @click="goBack">
          <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          <span>Go Back</span>
        </button>
      </div>

      <div class="mt-10 border-t border-slate-100 pt-6">
        <p class="text-xs font-black tracking-widest text-slate-600 uppercase">
          Security Reference: ERR_AUTH_INSUFFICIENT_PERMISSIONS
        </p>
      </div>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
  import { ArrowLeft, Home, ShieldAlert } from 'lucide-vue-next';
  import { useRouter } from 'vue-router';
  import AppCard from '@/components/shared/ui/AppCard.vue';

  const router = useRouter();

  const goHome = (): void => {
    void router.push({ name: 'my-data' });
  };

  const goBack = (): void => {
    if (window.history.length > 1) {
      router.back();
    } else {
      void router.push({ name: 'my-data' });
    }
  };
</script>
