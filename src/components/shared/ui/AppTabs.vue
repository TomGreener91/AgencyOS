<template>
  <div role="tablist" :aria-label="label" class="flex flex-wrap gap-1 border-b border-slate-200">
    <button
      v-for="tab in options"
      :key="tab.value"
      type="button"
      role="tab"
      :aria-selected="modelValue === tab.value"
      class="group focus-visible:ring-primary flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
      :class="
        modelValue === tab.value
          ? 'border-primary text-primary'
          : 'border-transparent text-slate-600 hover:text-slate-900'
      "
      @click="emit('update:modelValue', tab.value)"
    >
      <component
        :is="tab.icon"
        v-if="tab.icon"
        class="motion-icon-pop h-4 w-4 shrink-0"
        aria-hidden="true"
      />
      <span>{{ tab.label }}</span>
      <span
        v-if="tab.badge"
        class="rounded-full px-1.5 py-0.5 text-xs leading-none font-bold"
        :class="
          tab.badgeVariant === 'danger' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'
        "
      >
        {{ tab.badge }}
      </span>
    </button>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
  import type { AppTabOption as TabOption } from '@/components/shared/ui/appTabs';

  /** Re-exported for existing imports; new code should import it from `appTabs.ts`. */
  export type AppTabOption<V extends string = string> = TabOption<V>;

  defineProps<{
    modelValue: T;
    options: readonly TabOption<T>[];
    /** Accessible name for the tab list (named like `AppSegmented`'s `label`). */
    label?: string;
  }>();

  const emit = defineEmits<{
    'update:modelValue': [value: T];
  }>();
</script>
