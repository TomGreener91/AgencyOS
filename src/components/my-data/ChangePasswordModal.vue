<template>
  <AppModal
    :is-open="open"
    title="Change Password"
    max-width="max-w-md"
    :close-on-backdrop="!saving"
    @close="handleClose"
  >
    <form :id="formId" class="space-y-4" @submit.prevent="handleSubmit">
      <p class="muted text-xs">Confirm your current password to set a new one.</p>
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ error }}
      </div>

      <div>
        <div class="relative">
          <label :for="currentPasswordId" class="block">
            <span class="label-base">Current Password</span>
            <input
              :id="currentPasswordId"
              v-model="currentPassword"
              :type="showCurrent ? 'text' : 'password'"
              required
              autocomplete="current-password"
              class="input-base pe-10"
            />
          </label>
          <button
            type="button"
            :aria-label="showCurrent ? 'Hide current password' : 'Show current password'"
            class="focus-visible:ring-primary absolute end-2.5 bottom-2 rounded-md p-1 text-slate-500 hover:text-slate-800 focus-visible:ring-2 focus-visible:outline-none"
            @click="showCurrent = !showCurrent"
          >
            <EyeOff v-if="showCurrent" class="h-4 w-4" aria-hidden="true" />
            <Eye v-else class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div>
        <div class="relative">
          <label :for="newPasswordId" class="block">
            <span class="label-base">New Password</span>
            <input
              :id="newPasswordId"
              v-model="newPassword"
              :type="showNew ? 'text' : 'password'"
              required
              minlength="8"
              autocomplete="new-password"
              placeholder="Minimum 8 characters"
              class="input-base pe-10"
            />
          </label>
          <button
            type="button"
            :aria-label="showNew ? 'Hide new password' : 'Show new password'"
            class="focus-visible:ring-primary absolute end-2.5 bottom-2 rounded-md p-1 text-slate-500 hover:text-slate-800 focus-visible:ring-2 focus-visible:outline-none"
            @click="showNew = !showNew"
          >
            <EyeOff v-if="showNew" class="h-4 w-4" aria-hidden="true" />
            <Eye v-else class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div>
        <label :for="confirmPasswordId" class="block">
          <span class="label-base">Confirm New Password</span>
          <input
            :id="confirmPasswordId"
            v-model="confirmPassword"
            :type="showNew ? 'text' : 'password'"
            required
            minlength="8"
            autocomplete="new-password"
            class="input-base"
          />
        </label>
      </div>
    </form>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <AppButton variant="secondary" :disabled="saving" @click="handleClose">Cancel</AppButton>
        <AppButton type="submit" variant="primary" :form="formId" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Updating password" color-class="text-white" />
          <span>{{ saving ? 'Updating...' : 'Update Password' }}</span>
        </AppButton>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { Eye, EyeOff } from 'lucide-vue-next';
  import { ref, useId, watch } from 'vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { changePassword } from '@/lib/firebase';
  import { useToastStore } from '@/stores/toast.store';
  import { logger } from '@/utils/logger';

  const props = defineProps<{
    open: boolean;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const toastStore = useToastStore();

  const formId = useId();
  const currentPasswordId = useId();
  const newPasswordId = useId();
  const confirmPasswordId = useId();

  const currentPassword = ref('');
  const newPassword = ref('');
  const confirmPassword = ref('');
  const showCurrent = ref(false);
  const showNew = ref(false);
  const saving = ref(false);
  const error = ref<string | null>(null);

  const resetForm = (): void => {
    currentPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
    showCurrent.value = false;
    showNew.value = false;
    error.value = null;
  };

  watch(
    () => props.open,
    (isOpen) => {
      if (isOpen) resetForm();
    },
  );

  const extractCode = (err: unknown): string =>
    typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';

  const mapPasswordError = (err: unknown): string => {
    const code = extractCode(err);
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      return 'Your current password is incorrect.';
    }
    if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') {
      return 'The new password does not meet the password requirements.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    if (code === 'auth/requires-recent-login') {
      return 'Please sign out and sign back in before changing your password.';
    }
    return 'Unable to update your password right now. Please try again.';
  };

  const handleClose = (): void => {
    if (saving.value) return;
    resetForm();
    emit('close');
  };

  const handleSubmit = async (): Promise<void> => {
    error.value = null;

    if (newPassword.value !== confirmPassword.value) {
      error.value = 'New passwords do not match.';
      return;
    }
    if (newPassword.value === currentPassword.value) {
      error.value = 'New password must be different from your current password.';
      return;
    }

    saving.value = true;
    try {
      await changePassword(currentPassword.value, newPassword.value);
      toastStore.success('Password updated.');
      resetForm();
      emit('close');
    } catch (err: unknown) {
      logger.warn('Password change failed:', err);
      error.value = mapPasswordError(err);
    } finally {
      saving.value = false;
    }
  };
</script>
