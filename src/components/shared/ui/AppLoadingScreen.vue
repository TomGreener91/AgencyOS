<template>
  <div
    role="status"
    aria-live="polite"
    :class="
      fullPage
        ? 'fixed inset-0 z-50 flex items-center justify-center bg-white/90 backdrop-blur-sm'
        : 'm-4 flex min-h-[400px] w-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50'
    "
  >
    <div class="flex flex-col items-center justify-center space-y-4 text-center">
      <div class="relative flex items-center justify-center">
        <AppLoader :size="44" :label="message" color-class="text-primary relative z-10" />
        <div
          class="border-primary/20 absolute -inset-2 rounded-full border-2 opacity-20 motion-safe:animate-ping"
          aria-hidden="true"
        />
      </div>
      <div class="flex flex-col items-center">
        <span class="text-sm font-semibold tracking-tight text-slate-900">
          {{ message }}
        </span>
        <span class="mt-1 text-xs font-medium text-slate-600">Please wait a moment</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import AppLoader from '@/components/shared/ui/AppLoader.vue';

  withDefaults(
    defineProps<{
      message?: string;
      fullPage?: boolean;
    }>(),
    {
      message: 'Loading...',
      fullPage: false,
    },
  );
</script>
