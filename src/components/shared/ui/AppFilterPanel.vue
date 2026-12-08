<template>
  <div>
    <slot />
    <div v-if="canClear" class="col-span-full flex justify-end">
      <button type="button" class="btn-ghost px-2 py-1 text-xs" @click="emit('clear')">
        <X class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Clear all filters</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { X } from 'lucide-vue-next';
  import { provide } from 'vue';
  import { SELECT_DISPLAY_KEY } from '@/components/shared/ui/selectDisplay';

  defineProps<{
    /** Shows a "Clear all filters" button at the end of the panel. */
    canClear?: boolean;
  }>();
  const emit = defineEmits<{ clear: [] }>();

  // Selects inside a filter panel stay one line high and can be emptied with an ×.
  provide(SELECT_DISPLAY_KEY, { compact: true, clearable: true });
</script>
