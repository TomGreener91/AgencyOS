<template>
  <AppModal
    :is-open="isOpen"
    :title="title"
    max-width="max-w-md"
    :close-on-backdrop="!loading"
    @close="handleCancel"
  >
    <p class="text-sm leading-relaxed text-slate-600">
      {{ message }}
    </p>

    <template #footer>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="loading" @click="handleCancel">
          {{ cancelLabel }}
        </button>
        <button
          type="button"
          :class="confirmButtonClass"
          :disabled="loading"
          @click="emit('confirm')"
        >
          <AppLoader v-if="loading" :size="16" label="Processing" color-class="text-white" />
          <span>{{ confirmLabel }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';

  const props = withDefaults(
    defineProps<{
      isOpen: boolean;
      title: string;
      message: string;
      confirmLabel?: string;
      cancelLabel?: string;
      variant?: 'danger' | 'warning' | 'primary';
      loading?: boolean;
    }>(),
    {
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      variant: 'danger',
      loading: false,
    },
  );

  const emit = defineEmits<{
    confirm: [];
    cancel: [];
  }>();

  const confirmButtonClass = computed(() => {
    if (props.variant === 'danger') return 'btn-danger';
    if (props.variant === 'warning') {
      return 'inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-amber-700 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50';
    }
    return 'btn-primary';
  });

  const handleCancel = (): void => {
    if (!props.loading) {
      emit('cancel');
    }
  };
</script>
