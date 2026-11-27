<template>
  <div v-if="chips.length" class="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
    <span
      v-for="chip in chips"
      :key="chip.id"
      class="tag-chip group border border-blue-200 bg-blue-50 text-blue-800"
    >
      {{ chip.label }}
      <button
        type="button"
        class="focus-visible:ring-primary -me-1 rounded-full p-0.5 hover:bg-blue-100 focus-visible:ring-2 focus-visible:outline-none"
        :aria-label="`Remove filter ${chip.label}`"
        @click="emit('remove', chip)"
      >
        <X class="motion-icon-pop h-3 w-3" aria-hidden="true" />
      </button>
    </span>
    <button type="button" class="btn-ghost px-2 py-1 text-xs" @click="emit('clear')">
      Clear all
    </button>
  </div>
</template>

<script setup lang="ts">
  import { X } from 'lucide-vue-next';
  import type { FilterChip } from '@/utils/filters';

  defineProps<{ chips: FilterChip[] }>();
  const emit = defineEmits<{ remove: [chip: FilterChip]; clear: [] }>();
</script>
