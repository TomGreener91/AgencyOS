<template>
  <div class="fixed end-4 bottom-4 z-[55] flex flex-col items-end gap-2">
    <div
      v-if="status"
      role="status"
      aria-live="polite"
      class="mb-1 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
    >
      <p class="text-xs font-bold text-slate-900">{{ status }}</p>
    </div>

    <p
      class="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow"
      :class="runsLocally ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'"
    >
      <component :is="runsLocally ? HardDrive : Cloud" class="h-3.5 w-3.5" aria-hidden="true" />
      {{
        usingLocalApi
          ? 'Local API (in memory)'
          : usingEmulators
            ? 'Local emulators'
            : 'Live Firebase project'
      }}
    </p>

    <button
      v-if="!usingLocalApi"
      type="button"
      :disabled="provisioning || loading"
      class="focus-visible:ring-primary flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-lg transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
      @click="provisionAuthUsers"
    >
      <ShieldCheck
        class="h-4 w-4"
        :class="provisioning ? 'motion-safe:animate-pulse' : ''"
        aria-hidden="true"
      />
      <span>{{ provisioning ? 'Provisioning...' : 'Provision Auth Users' }}</span>
    </button>

    <button
      type="button"
      :disabled="loading || provisioning || !runsLocally"
      :title="
        runsLocally
          ? undefined
          : 'Resetting only runs locally. Start the app with npm run dev or npm run dev:local.'
      "
      class="focus-visible:ring-danger flex items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-2xl transition-colors hover:bg-rose-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
      @click="isConfirmOpen = true"
    >
      <RefreshCcw
        class="h-4 w-4"
        :class="loading ? 'motion-safe:animate-spin' : ''"
        aria-hidden="true"
      />
      <span>{{ loading ? 'Resetting...' : 'Hard Reset DB' }}</span>
    </button>

    <AppConfirmModal
      :is-open="isConfirmOpen"
      title="Confirm Database Wipe & Re-seed"
      :message="
        usingLocalApi
          ? 'This reloads the sample data into the in-memory database of the local API. Continue?'
          : 'This empties every table in the Postgres database the emulators use (DATABASE_URL) and reloads the sample data. It refuses a database that is not sample data. Continue?'
      "
      confirm-label="Wipe & Re-seed"
      variant="danger"
      :loading="loading"
      @confirm="performReset"
      @cancel="isConfirmOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
  import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
  import { Cloud, HardDrive, RefreshCcw, ShieldCheck } from 'lucide-vue-next';
  import { onBeforeUnmount, ref } from 'vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import * as INITIAL_DATA from '@/data/initialData';
  import { getAdminAuth, usingEmulators, usingLocalApi } from '@/lib/firebase';
  import { ApiRequestError } from '@/services/api.service';
  import { seedSampleData } from '@/services/devSeed.service';
  import { useToastStore } from '@/stores/toast.store';
  import { logger } from '@/utils/logger';

  const toastStore = useToastStore();
  const runsLocally = usingEmulators || usingLocalApi;

  const isConfirmOpen = ref(false);
  const loading = ref(false);
  const provisioning = ref(false);
  const status = ref<string | null>(null);
  let statusTimeout: ReturnType<typeof setTimeout> | null = null;

  const setTimedStatus = (message: string): void => {
    if (statusTimeout) {
      clearTimeout(statusTimeout);
    }
    status.value = message;
    statusTimeout = setTimeout(() => {
      status.value = null;
      statusTimeout = null;
    }, 5000);
  };

  const performReset = async (): Promise<void> => {
    loading.value = true;
    try {
      if (!runsLocally) {
        toastStore.error('Resetting only runs locally.');
        return;
      }
      await seedSampleData();
      logger.info('Database reset successfully with initial data');
      isConfirmOpen.value = false;
      window.location.reload();
    } catch (err: unknown) {
      logger.error('Database reset failed:', err);
      toastStore.error(
        err instanceof ApiRequestError && err.fromApi
          ? err.message
          : 'Database reset failed. Check logs for details.',
      );
    } finally {
      loading.value = false;
    }
  };

  const provisionAuthUsers = async (): Promise<void> => {
    const pass = import.meta.env.VITE_DEBUG_ACCOUNT_PASSWORD;
    if (!import.meta.env.DEV || !pass) {
      status.value = 'Set VITE_DEBUG_ACCOUNT_PASSWORD in .env to provision debug accounts.';
      return;
    }
    provisioning.value = true;
    status.value = 'Provisioning...';
    const adminAuth = getAdminAuth();

    let successCount = 0;
    let errorCount = 0;

    try {
      for (const member of INITIAL_DATA.STAFF) {
        try {
          const userCred = await createUserWithEmailAndPassword(adminAuth, member.email, pass);
          await updateProfile(userCred.user, { displayName: member.fullName });
          successCount += 1;
        } catch (err: unknown) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (code === 'auth/email-already-in-use') {
            successCount += 1;
          } else {
            logger.error(`Failed to provision ${member.email}:`, err);
            errorCount += 1;
          }
        }
      }

      setTimedStatus(`Success: ${successCount} users. Errors: ${errorCount}`);
      toastStore.success(`Provisioned ${successCount} dev users (${errorCount} errors).`);
    } catch (err: unknown) {
      logger.error('Provisioning failed:', err);
      setTimedStatus('Provisioning failed.');
      toastStore.error('Provisioning auth users failed.');
    } finally {
      try {
        await adminAuth.signOut();
      } catch (signOutErr: unknown) {
        logger.warn('Failed to sign out secondary admin auth instance:', signOutErr);
      }
      provisioning.value = false;
    }
  };

  onBeforeUnmount(() => {
    if (statusTimeout) {
      clearTimeout(statusTimeout);
    }
  });
</script>
