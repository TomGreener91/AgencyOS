<template>
  <div v-if="alerts.length" class="space-y-2">
    <div
      v-for="alert in alerts"
      :key="alert.tagId"
      :role="alert.level === 'danger' ? 'alert' : 'status'"
      class="flex items-start gap-2 rounded-xl border p-3 text-sm font-medium"
      :class="LEVEL_CLASSES[alert.level]"
    >
      <component
        :is="LEVEL_ICONS[alert.level]"
        class="mt-0.5 h-4 w-4 shrink-0"
        aria-hidden="true"
      />
      <p v-if="alert.message === alert.tagName" class="font-bold">{{ alert.tagName }}</p>
      <p v-else>
        <span class="font-bold">{{ alert.tagName }}:</span>
        {{ alert.message }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { Info, OctagonAlert, TriangleAlert } from 'lucide-vue-next';
  import { computed, type Component } from 'vue';
  import { useTagContext } from '@/composables/useTagContext';
  import { collectTagAlerts, type TagAlert } from '@/utils/tags';

  const props = defineProps<{ tagIds: string[] }>();

  const LEVEL_CLASSES: Record<TagAlert['level'], string> = {
    danger: 'border-red-200 bg-red-50 text-red-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
    info: 'border-blue-200 bg-blue-50 text-blue-800',
  };

  const LEVEL_ICONS: Record<TagAlert['level'], Component> = {
    danger: OctagonAlert,
    warning: TriangleAlert,
    info: Info,
  };

  const ctx = useTagContext();
  const alerts = computed(() => collectTagAlerts(props.tagIds, ctx.value));
</script>
