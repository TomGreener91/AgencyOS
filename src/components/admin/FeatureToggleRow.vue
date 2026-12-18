<template>
  <div
    class="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-3.5 py-2.5"
    :class="parentOff ? 'opacity-60' : ''"
  >
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <p :id="labelId" class="text-sm font-semibold text-slate-900">
          {{ item.label }}
        </p>
        <AppBadge v-if="parentOff" variant="neutral">Hidden by parent</AppBadge>
      </div>
      <p v-if="item.description" class="mt-0.5 text-xs text-slate-600">
        {{ item.description }}
      </p>
    </div>

    <button
      type="button"
      role="switch"
      :disabled="disabled || parentOff"
      :aria-checked="checked"
      :aria-labelledby="labelId"
      class="focus-visible:ring-primary relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      :class="checked ? 'bg-primary' : 'bg-slate-300'"
      @click="emit('toggle')"
    >
      <span
        class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200"
        :class="checked ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'"
      />
    </button>
  </div>
</template>

<script setup lang="ts">
  import { useId } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import type { FeatureDefinition } from '@/constants/features';

  defineProps<{
    item: FeatureDefinition;
    checked: boolean;
    parentOff: boolean;
    disabled: boolean;
  }>();

  const emit = defineEmits<{
    toggle: [];
  }>();

  const labelId = useId();
</script>
