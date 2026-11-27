<template>
  <ul v-if="featured.length" class="inline-flex items-center gap-1" aria-label="Featured tags">
    <li
      v-for="tag in featured"
      :key="tag.id"
      class="group flex items-center justify-center rounded-full"
      :class="[
        sizeClass,
        UI_COLOR_MAP[tag.color ?? 'gray'].bg,
        UI_COLOR_MAP[tag.color ?? 'gray'].text,
      ]"
      :title="tag.name"
    >
      <component
        :is="getIcon(tag.icon)"
        class="motion-icon-pop"
        :class="iconClass"
        aria-hidden="true"
      />
      <span class="sr-only">{{ tag.name }}</span>
    </li>
  </ul>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useTagContext } from '@/composables/useTagContext';
  import { getIcon } from '@/constants/icons';
  import type { ConfigItem } from '@/types/config';
  import { featuredTagIds } from '@/utils/tags';

  const props = withDefaults(defineProps<{ tagIds: string[]; size?: 'sm' | 'md' }>(), {
    size: 'sm',
  });

  const ctx = useTagContext();

  const featured = computed<ConfigItem[]>(() =>
    featuredTagIds(props.tagIds, ctx.value)
      .map((id) => ctx.value.tags.get(id))
      .filter((tag): tag is ConfigItem => Boolean(tag && !tag.archived)),
  );

  const sizeClass = computed(() => (props.size === 'md' ? 'h-7 w-7' : 'h-5 w-5'));
  const iconClass = computed(() => (props.size === 'md' ? 'h-4 w-4' : 'h-3 w-3'));
</script>
