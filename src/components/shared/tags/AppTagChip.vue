<template>
  <span class="tag-chip group" :class="colorClasses" :title="tag.description || tag.name">
    <component :is="getIcon(tag.icon)" class="motion-icon-wiggle h-3.5 w-3.5" aria-hidden="true" />
    <span>{{ tag.name }}</span>
    <button
      v-if="removable"
      type="button"
      class="focus-visible:ring-primary -me-1 rounded-full p-0.5 transition-colors hover:bg-black/10 focus-visible:ring-2 focus-visible:outline-none"
      :aria-label="`Remove tag ${tag.name}`"
      @click="emit('remove')"
    >
      <X class="h-3 w-3" aria-hidden="true" />
    </button>
  </span>
</template>

<script setup lang="ts">
  import { X } from 'lucide-vue-next';
  import { computed } from 'vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { getIcon } from '@/constants/icons';
  import type { ConfigItem } from '@/types/config';

  const props = defineProps<{ tag: ConfigItem; removable?: boolean }>();
  const emit = defineEmits<{ remove: [] }>();

  const colorClasses = computed(() => {
    const styles = UI_COLOR_MAP[props.tag.color ?? 'gray'];
    return [styles.bg, styles.text];
  });
</script>
